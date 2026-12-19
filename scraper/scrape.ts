import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium, type BrowserContext } from "playwright";
import WebSocket from "ws";
import { parseProfileLinks, photoExpired, profileId, profilePage, stalePhotos, withoutPages, type RawLink } from "../lib/facebook";
import type { Friend, ImportStatus, RoomView } from "../lib/types";

try {
  process.loadEnvFile(".env.local");
} catch {}

const args = process.argv.slice(2);
const flag = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const roomFlag = flag("--room")?.toUpperCase();
const force = args.includes("--force");
const appUrl = (flag("--url") ?? process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const wsUrl = appUrl.replace(/^http/, "ws");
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
      const family = /^(Familiemedlemmer|Family members)$/.test(a.closest("section")?.querySelector("h2")?.textContent?.trim() ?? "");
      let row: Element = a;
      while (family && row.parentElement && !row.querySelector("image")) row = row.parentElement;
      const image = row.querySelector("image");
      return {
        href: (a as HTMLAnchorElement).href,
        text: (a.textContent ?? "").trim(),
        img: a.querySelector("img")?.src ?? image?.getAttribute("xlink:href") ?? image?.getAttribute("href") ?? undefined,
        family,
      };
    }),
  );
  return { links, ownerId: profileId(page.url().replace(/\/friends\/?$/, "")) ?? "" };
};

interface Scraped {
  friends: Friend[];
  details?: Friend[];
  family: Friend[];
}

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

let context: BrowserContext | undefined;
const browser = async () => {
  if (context) return context;
  context = await openBrowser(true).catch((error: Error) => {
    throw Object.assign(error, { launch: true });
  });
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
      const data = JSON.parse(readFileSync(`.fb-cache/${file}`, "utf8")) as Friend[] | Scraped;
      return Array.isArray(data)
        ? withoutPages(data)
        : [...withoutPages(data.friends, data.details), ...withoutPages(data.details ? data.family : [])];
    });

const staleMe = () => existsSync(".fb-cache/me.json") && stalePhotos(JSON.parse(readFileSync(".fb-cache/me.json", "utf8")) as Friend[]);

const me = async (target: Target) => {
  await cached(
    "me",
    async () => {
      const { links, ownerId } = await collect(await browser(), "https://www.facebook.com/me/friends");
      return parseProfileLinks(links, ownerId);
    },
    (data) => !stalePhotos(data),
  );
  const people = savedPeople().sort((a, b) => Number(photoExpired(b.photoUrl)) - Number(photoExpired(a.photoUrl)));
  const friends = [...new Map(people.map((f) => [f.id, f])).values()];
  await upload(target, { status: "imported", friends, family: [] });
  console.log(`Uploaded ${friends.length} people from all saved friend lists.`);
};

const openRoom = (code: string) =>
  new Promise<{ ws: WebSocket; view: RoomView }>((resolve, reject) => {
    const ws = new WebSocket(`${wsUrl}/api/rooms/${code}/ws`);
    const done = (error: Error) => {
      ws.removeAllListeners();
      ws.on("error", () => {});
      ws.terminate();
      reject(error);
    };
    ws.once("error", done);
    ws.once("close", () => done(new Error(`Disconnected from room ${code}.`)));
    ws.once("message", (raw) => {
      const body = JSON.parse(String(raw)) as RoomView & { error?: string };
      if (body.error) return done(new Error(`Room ${code} does not exist. Create a room and run the command it shows.`));
      ws.removeAllListeners("error");
      ws.removeAllListeners("close");
      ws.on("error", () => {});
      resolve({ ws, view: body });
    });
  });

const tried = new Set<string>();
const nextPlayer = (code: string, view?: RoomView) => {
  if (!force)
    for (const p of view?.players ?? []) if (["imported", "hidden", "failed"].includes(p.importStatus)) tried.delete(`${code}:${p.id}`);
  return view?.players.find((p) => !tried.has(`${code}:${p.id}`) && (force || p.importStatus === "pending"));
};

const importRoom = async (target: Target) => {
  const opened = await openRoom(target.code).catch((error: Error) => {
    if (error.message.includes("does not exist")) throw error;
    return undefined;
  });
  if (!opened) return false;
  let { ws, view: latest } = opened;
  let current: string | undefined;
  let done = false;
  const setCurrent = (id?: string) => [
    (current = id),
    ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ key: target.adminKey, current })),
  ];
  const listen = (socket: WebSocket) => {
    ws = socket;
    socket.on("open", () => setCurrent(current));
    socket.on("message", (raw) => {
      const body = JSON.parse(String(raw)) as RoomView & { error?: string };
      if (!body.error) latest = body;
    });
    socket.on("error", () => {});
    socket.on("close", () => setTimeout(() => done || listen(new WebSocket(`${wsUrl}/api/rooms/${target.code}/ws`)), 1000));
  };
  listen(ws);
  try {
    let imported = false;
    if (!latest.friendsVersion || staleMe()) {
      setCurrent();
      await me(target);
    }
    for (let player = nextPlayer(target.code, latest); player; player = nextPlayer(target.code, latest)) {
      imported = true;
      tried.add(`${target.code}:${player.id}`);
      await importPlayer(target, player, setCurrent);
    }
    return imported;
  } finally {
    done = true;
    ws.close();
  }
};

const watch = async (target: Target) => {
  let ws: WebSocket | undefined;
  let current: string | undefined;
  let latest: RoomView | undefined;
  let running = false;
  let initialized = false;
  const notify = () => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ key: target.adminKey, current }));
  const drain = async () => {
    if (running) return;
    running = true;
    try {
      if (!initialized) {
        await me(target);
        initialized = true;
        console.log("Watching the room. New players are imported automatically. Press Ctrl+C to stop.");
      }
      for (let player = nextPlayer(target.code, latest); player; player = nextPlayer(target.code, latest)) {
        tried.add(`${target.code}:${player.id}`);
        await importPlayer(target, player, (id) => [(current = id), notify()]);
      }
    } finally {
      running = false;
    }
  };
  const connect = () => {
    const socket = new WebSocket(`${wsUrl}/api/rooms/${target.code}/ws`);
    ws = socket;
    socket.on("open", notify);
    socket.on("message", (raw) => {
      const body = JSON.parse(String(raw)) as RoomView & { error?: string };
      if (body.error) {
        console.error(`Room ${target.code} does not exist. Create a room and run the command it shows.`);
        process.exit(1);
      }
      if (body.nextCode && body.nextCode !== target.code) {
        target = { ...target, code: body.nextCode };
        latest = undefined;
        console.log(`Switched to room ${target.code}.`);
        socket.removeAllListeners("message");
        socket.close();
        return;
      }
      latest = body;
      void drain().catch((error: Error) => {
        console.error(error.message);
        process.exit(1);
      });
    });
    socket.on("error", () => {});
    socket.on("close", () => setTimeout(connect, 1000));
  };
  connect();
  await new Promise(() => {});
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

const importPlayer = async (target: Target, player: RoomView["players"][number], setCurrent: (id?: string) => void) => {
  setCurrent(player.id);
  try {
    const scraped = await cached<Scraped>(
      player.id,
      async () => {
        const friends = parseProfileLinks((await collect(await browser(), profilePage(player.profileUrl, "friends"))).links, player.id);
        await wait(2000, 5000);
        const { links } = await collect(await browser(), profilePage(player.profileUrl, "directory_personal_details"));
        await wait(2000, 5000);
        return {
          friends,
          details: parseProfileLinks(links, player.id),
          family: parseProfileLinks(
            links.filter((l) => l.family),
            player.id,
          ),
        };
      },
      (data) => data.friends.length > 0 && !!data.details && !stalePhotos(data.friends),
    );
    const friends = withoutPages(scraped.friends, scraped.details);
    const { family } = scraped;
    const status = friends.length ? "imported" : "hidden";
    await upload(target, { playerId: player.id, status, friends, family });
    console.log(`${player.name}: ${status}, ${friends.length} friends, ${family.length} family members.`);
  } catch (error) {
    if ((error as { launch?: boolean }).launch) throw error;
    console.error(`${player.name}: failed. ${(error as Error).message}`);
    await upload(target, { playerId: player.id, status: "failed", friends: [], family: [] }).catch(() => undefined);
  }
  setCurrent(undefined);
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
