import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium, type BrowserContext } from "playwright";
import { parseProfileLinks, profileId, profilePage, withoutPages, type RawLink } from "../lib/facebook";
import type { Friend, ImportStatus, RoomView } from "../lib/types";

try {
  process.loadEnvFile(".env.local");
} catch {}

const args = process.argv.slice(2);
const flag = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const room = flag("--room")?.toUpperCase();
const force = args.includes("--force");
const appUrl = (flag("--url") ?? process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const adminKey = flag("--key") ?? process.env.ROOM_ADMIN_KEY ?? "";

const wait = (min: number, max: number) => new Promise((resolve) => setTimeout(resolve, min + Math.random() * (max - min)));

const openBrowser = () => chromium.launchPersistentContext(".fb-profile", { headless: false, viewport: null });

const collect = async (context: BrowserContext, url: string) => {
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(url, { waitUntil: "domcontentloaded" });
  if (page.url().includes("/login")) throw new Error("Facebook is not logged in. Run `pnpm scrape login` first.");
  await wait(2000, 4000);
  const anchors = page.locator('[role="main"] a[href]');
  for (let last = -1, stable = 0; stable < 3;) {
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

let current: string | undefined;
const beat = () =>
  fetch(`${appUrl}/api/rooms/${room}/import`, {
    method: "PATCH",
    headers: { "content-type": "application/json", "x-admin-key": adminKey },
    body: JSON.stringify({ current }),
  }).catch(() => undefined);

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

const savedPeople = () =>
  readdirSync(".fb-cache")
    .filter((file) => file.endsWith(".json"))
    .flatMap((file) => {
      const data = JSON.parse(readFileSync(`.fb-cache/${file}`, "utf8")) as Friend[] | { friends: Friend[]; family: Friend[] };
      const lists = Array.isArray(data) ? withoutPages(data) : withoutPages(data.friends, data.family);
      return [...lists.friends, ...lists.family];
    });

const me = async () => {
  await cached("me", async () => {
    const { links, ownerId } = await collect(await browser(), "https://www.facebook.com/me/friends");
    return parseProfileLinks(links, ownerId);
  });
  const friends = [...new Map(savedPeople().map((f) => [f.id, f])).values()];
  await upload({ status: "imported", friends, family: [] });
  console.log(`Uploaded ${friends.length} people from all saved friend lists.`);
};

const watch = async () => {
  setInterval(beat, 5000);
  await beat();
  await me();
  console.log("Watching the room. New players are imported automatically. Press Ctrl+C to stop.");
  const tried = new Set<string>();
  for (; ; await wait(3000, 3000)) {
    const res = await fetch(`${appUrl}/api/rooms/${room}`).catch(() => undefined);
    if (res?.status === 404) throw new Error(`Room ${room} does not exist. Create a room and run the command it shows.`);
    if (!res?.ok) continue;
    const view = (await res.json()) as RoomView;
    const todo = view.players.filter((p) => !tried.has(p.id) && (force || p.importStatus === "pending" || p.importStatus === "failed"));
    for (const player of todo) [tried.add(player.id), await importPlayer(player)];
  }
};

const watchRooms = async () => {
  console.log(`Watching ${appUrl} for new rooms.`);
  const started = new Set<string>();
  for (; ; await wait(5000, 5000)) {
    const res = await fetch(`${appUrl}/api/rooms`, { headers: { "x-scraper-key": process.env.SCRAPER_KEY ?? "" } }).catch(() => undefined);
    if (res?.status === 403) throw new Error("Set the SCRAPER_KEY of the app in .env.local.");
    if (!res?.ok) continue;
    for (const { code, adminKey } of (await res.json()) as { code: string; adminKey: string }[])
      if (!started.has(code))
        [
          started.add(code),
          spawn(process.execPath, [...process.execArgv, process.argv[1], "--room", code, "--key", adminKey, "--url", appUrl], {
            stdio: "inherit",
          }),
        ];
  }
};

const importPlayer = async (player: RoomView["players"][number]) => {
  current = player.id;
  await beat();
  try {
    const scraped = await cached(player.id, async () => {
      const friends = parseProfileLinks((await collect(await browser(), profilePage(player.profileUrl, "friends"))).links, player.id);
      await wait(2000, 5000);
      const family = parseProfileLinks((await collect(await browser(), profilePage(player.profileUrl, "about_family"))).links, player.id);
      await wait(2000, 5000);
      return { friends, family };
    });
    const { friends, family } = withoutPages(scraped.friends, scraped.family);
    const status = friends.length ? "imported" : "hidden";
    await upload({ playerId: player.id, status, friends, family });
    console.log(`${player.name}: ${status}, ${friends.length} friends, ${family.length} family members.`);
  } catch (error) {
    console.error(`${player.name}: failed. ${(error as Error).message}`);
    await upload({ playerId: player.id, status: "failed", friends: [], family: [] }).catch(() => undefined);
  }
  current = undefined;
  await me().catch(() => undefined);
};

if (args[0] === "login") {
  await login();
} else if (args[0] === "rooms") {
  await watchRooms();
} else if (room && adminKey) {
  await watch();
} else {
  console.log(`Usage:
  pnpm scrape login
  pnpm scrape rooms [--url http://localhost:3000]
  pnpm scrape --room ABCD --key KEY [--url http://localhost:3000] [--force]`);
  process.exit(1);
}
