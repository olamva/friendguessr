import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium, type BrowserContext } from "playwright";
import { parseProfileLinks, profileId, profilePage, withoutPages, type RawLink } from "../lib/facebook";
import type { Friend, ImportStatus, RoomView } from "../lib/types";

try {
  process.loadEnvFile(".env.local");
} catch {}

const args = process.argv.slice(2);
const flag = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const roomFlag = flag("--room")?.toUpperCase();
const force = args.includes("--force");
const appUrl = (flag("--url") ?? process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const keyFlag = flag("--key") ?? process.env.ROOM_ADMIN_KEY ?? "";

const wait = (min: number, max: number) => new Promise((resolve) => setTimeout(resolve, min + Math.random() * (max - min)));

const openBrowser = (headless: boolean) =>
  chromium.launchPersistentContext(".fb-profile", {
    headless,
    channel: "chromium",
    viewport: headless ? { width: 1280, height: 900 } : null,
  });

const collect = async (context: BrowserContext, url: string) => {
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(url, { waitUntil: "domcontentloaded" });
  if (!(await context.cookies("https://www.facebook.com")).some((c) => c.name === "c_user"))
    throw new Error("Facebook is not logged in. Run `pnpm scrape login` first.");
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

interface Target {
  code: string;
  adminKey: string;
}

const upload = async (
  { code, adminKey }: Target,
  body: { playerId?: string; status: ImportStatus; friends: Friend[]; family: Friend[] },
) => {
  const res = await fetch(`${appUrl}/api/rooms/${code}/import`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-admin-key": adminKey },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Upload failed with ${res.status}: ${await res.text()}`);
};

let active: { target: Target; current?: string } | undefined;
const beat = async () =>
  active &&
  fetch(`${appUrl}/api/rooms/${active.target.code}/import`, {
    method: "PATCH",
    headers: { "content-type": "application/json", "x-admin-key": active.target.adminKey },
    body: JSON.stringify({ current: active.current }),
  }).catch(() => undefined);
setInterval(beat, 5000).unref();

let context: BrowserContext | undefined;
const browser = async () => {
  if (context) return context;
  context = await openBrowser(true);
  const page = context.pages()[0] ?? (await context.newPage());
  const userAgent = (await page.evaluate(() => navigator.userAgent)).replace("HeadlessChrome", "Chrome");
  await (await context.newCDPSession(page)).send("Emulation.setUserAgentOverride", { userAgent });
  return context;
};

const cached = async <T>(name: string, scrape: () => Promise<T>, keep: (data: T) => boolean = () => true): Promise<T> => {
  const file = `.fb-cache/${name}.json`;
  const saved = !force && existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : undefined;
  if (saved && keep(saved)) return saved;
  const data = await scrape();
  mkdirSync(".fb-cache", { recursive: true });
  if (keep(data)) writeFileSync(file, JSON.stringify(data));
  return data;
};

const login = async () => {
  const context = await openBrowser(false);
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

const me = async (target: Target) => {
  await cached("me", async () => {
    const { links, ownerId } = await collect(await browser(), "https://www.facebook.com/me/friends");
    return parseProfileLinks(links, ownerId);
  });
  const friends = [...new Map(savedPeople().map((f) => [f.id, f])).values()];
  await upload(target, { status: "imported", friends, family: [] });
  console.log(`Uploaded ${friends.length} people from all saved friend lists.`);
};

const roomView = async (code: string) => {
  const res = await fetch(`${appUrl}/api/rooms/${code}`).catch(() => undefined);
  if (res?.status === 404) throw new Error(`Room ${code} does not exist. Create a room and run the command it shows.`);
  return res?.ok ? ((await res.json()) as RoomView) : undefined;
};

const tried = new Set<string>();
const importRoom = async (target: Target) => {
  const view = await roomView(target.code);
  if (!view) return false;
  if (!view.friendsVersion) await me(target);
  const todo = view.players.filter(
    (p) => p.importStatus === "pending" || (!tried.has(`${target.code}:${p.id}`) && (force || p.importStatus === "failed")),
  );
  for (const player of todo) [tried.add(`${target.code}:${player.id}`), await importPlayer(target, player)];
  return todo.length > 0;
};

const watch = async (target: Target) => {
  active = { target };
  await beat();
  await me(target);
  console.log("Watching the room. New players are imported automatically. Press Ctrl+C to stop.");
  for (; ; await wait(3000, 3000)) await importRoom(target);
};

const importAll = async () => {
  const res = await fetch(`${appUrl}/api/rooms`, { headers: { "x-scraper-key": process.env.SCRAPER_KEY ?? "" } });
  if (!res.ok) throw new Error(`Room list failed with ${res.status}. Set the SCRAPER_KEY of the app in .env.local.`);
  let busy = false;
  for (const target of (await res.json()) as Target[])
    busy = (await importRoom(target).catch((error: Error) => (console.error(error.message), false))) || busy;
  return busy;
};

const pending = async () => {
  for (;;) {
    while (await importAll());
    if (!context) return;
    await context.close();
    context = undefined;
  }
};

const importPlayer = async (target: Target, player: RoomView["players"][number]) => {
  active = { target, current: player.id };
  await beat();
  try {
    const scraped = await cached(
      player.id,
      async () => {
        const friends = parseProfileLinks((await collect(await browser(), profilePage(player.profileUrl, "friends"))).links, player.id);
        await wait(2000, 5000);
        const family = parseProfileLinks((await collect(await browser(), profilePage(player.profileUrl, "about_family"))).links, player.id);
        await wait(2000, 5000);
        return { friends, family };
      },
      (data) => data.friends.length > 0,
    );
    const { friends, family } = withoutPages(scraped.friends, scraped.family);
    const status = friends.length ? "imported" : "hidden";
    await upload(target, { playerId: player.id, status, friends, family });
    console.log(`${player.name}: ${status}, ${friends.length} friends, ${family.length} family members.`);
  } catch (error) {
    console.error(`${player.name}: failed. ${(error as Error).message}`);
    await upload(target, { playerId: player.id, status: "failed", friends: [], family: [] }).catch(() => undefined);
  }
  active = { target };
  await beat();
  await me(target).catch(() => undefined);
};

if (args[0] === "login") {
  await login();
} else if (args[0] === "pending") {
  await pending();
} else if (roomFlag && keyFlag) {
  await watch({ code: roomFlag, adminKey: keyFlag });
} else {
  console.log(`Usage:
  pnpm scrape login
  pnpm scrape pending [--url http://localhost:3000]
  pnpm scrape --room ABCD --key KEY [--url http://localhost:3000] [--force]`);
  process.exit(1);
}
