import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium, type BrowserContext } from "playwright";
import { parseProfileLinks, profileId, profilePage, type RawLink } from "../lib/facebook";
import type { Friend, ImportStatus, RoomView } from "../lib/types";

try {
  process.loadEnvFile(".env.local");
} catch {}

const args = process.argv.slice(2);
const command = args[0];
const room = args.includes("--room") ? args[args.indexOf("--room") + 1]?.toUpperCase() : undefined;
const force = args.includes("--force");
const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const adminKey = process.env.ROOM_ADMIN_KEY ?? "";

const wait = (min: number, max: number) => new Promise((resolve) => setTimeout(resolve, min + Math.random() * (max - min)));

const openBrowser = () => chromium.launchPersistentContext(".fb-profile", { headless: false, viewport: null });

const collect = async (context: BrowserContext, url: string) => {
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(url, { waitUntil: "domcontentloaded" });
  if (page.url().includes("/login")) throw new Error("Facebook is not logged in. Run `pnpm scrape login` first.");
  await wait(2000, 4000);
  const anchors = page.locator('[role="main"] a[href]');
  for (let last = -1, stable = 0; stable < 3; ) {
    const count = await anchors.count();
    stable = count === last ? stable + 1 : 0;
    last = count;
    await page.mouse.wheel(0, 5000);
    await wait(1000, 2000);
  }
  const links: RawLink[] = await anchors.evaluateAll((nodes) =>
    nodes.map((a) => {
      const image = a.querySelector("image");
      return {
        href: (a as HTMLAnchorElement).href,
        text: (a.textContent ?? "").trim(),
        img: a.querySelector("img")?.src ?? image?.getAttribute("xlink:href") ?? image?.getAttribute("href") ?? undefined,
      };
    }),
  );
  return { links, ownerId: profileId(page.url().replace(/\/(friends|about_family)\/?$/, "")) ?? "" };
};

const upload = async (body: { playerId?: string; status: ImportStatus; friends: Friend[]; family: Friend[] }) => {
  const res = await fetch(`${appUrl}/api/rooms/${room}/import`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-admin-key": adminKey },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Upload failed with ${res.status}: ${await res.text()}`);
};

let context: BrowserContext | undefined;
const browser = async () => (context ??= await openBrowser());

const cached = async <T>(name: string, scrape: () => Promise<T>): Promise<T> => {
  const file = `.fb-cache/${name}.json`;
  if (!force && existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as T;
  const data = await scrape();
  mkdirSync(".fb-cache", { recursive: true });
  writeFileSync(file, JSON.stringify(data));
  return data;
};

const login = async () => {
  const context = await openBrowser();
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto("https://www.facebook.com/");
  console.log("Log in to Facebook in the browser window. Close the window when you are done.");
  await page.waitForEvent("close", { timeout: 0 });
  await context.close();
};

const me = async () => {
  const friends = await cached("me", async () => {
    const { links, ownerId } = await collect(await browser(), "https://www.facebook.com/me/friends");
    return parseProfileLinks(links, ownerId);
  });
  await upload({ status: "imported", friends, family: [] });
  console.log(`Uploaded ${friends.length} of your friends.`);
};

const players = async () => {
  const res = await fetch(`${appUrl}/api/rooms/${room}`);
  if (!res.ok) throw new Error(`Cannot load room ${room}: ${res.status}`);
  const view = (await res.json()) as RoomView;
  const todo = view.players.filter((p) => force || p.importStatus !== "imported");
  console.log(`Importing ${todo.length} of ${view.players.length} players. Add --force to scrape all players again.`);
  for (const player of todo) {
    try {
      const { friends, family } = await cached(player.id, async () => {
        const friends = parseProfileLinks((await collect(await browser(), profilePage(player.profileUrl, "friends"))).links, player.id);
        await wait(2000, 5000);
        const family = parseProfileLinks((await collect(await browser(), profilePage(player.profileUrl, "about_family"))).links, player.id);
        await wait(2000, 5000);
        return { friends, family };
      });
      const status = friends.length ? "imported" : "hidden";
      await upload({ playerId: player.id, status, friends, family });
      console.log(`${player.name}: ${status}, ${friends.length} friends, ${family.length} family members.`);
    } catch (error) {
      console.error(`${player.name}: failed. ${(error as Error).message}`);
      await upload({ playerId: player.id, status: "failed", friends: [], family: [] }).catch(() => undefined);
    }
  }
};

const commands: Record<string, () => Promise<void>> = { login, me, players };

if (!commands[command] || (command !== "login" && (!room || !adminKey))) {
  console.log(`Usage:
  pnpm scrape login
  pnpm scrape me --room ABCD
  pnpm scrape players --room ABCD [--force]

Set APP_URL and ROOM_ADMIN_KEY in .env.local first.`);
  process.exit(1);
}

await commands[command]();
await context?.close();
