import { EventEmitter } from "node:events";
import { createServer } from "node:http";
import next from "next";
import { WebSocketServer, type WebSocket } from "ws";
import { langOf, type Lang } from "./lib/i18n.ts";

const port = Number(process.env.PORT ?? 3000);
const hostname = process.env.HOSTNAME ?? "0.0.0.0";
const changes = ((globalThis as { roomChanges?: EventEmitter }).roomChanges ??= new EventEmitter());

const app = next({ dev: process.env.NODE_ENV !== "production", hostname, port });
await app.prepare();
const handle = app.getRequestHandler();
const upgrade = app.getUpgradeHandler();

const rooms = new Map<string, Set<WebSocket>>();
const admins = new Set<WebSocket>();
const hosts = ((globalThis as { roomHosts?: Map<string, number> }).roomHosts ??= new Map());
const scrapers = ((globalThis as { roomScrapers?: Map<string, Set<{ current?: string; at: number }>> }).roomScrapers ??= new Map());
const devices = ((globalThis as { roomDevices?: Map<string, Map<string, number>> }).roomDevices ??= new Map());
const deviceCount = (code: string, device: string, delta: number) => {
  const counts = devices.get(code) ?? devices.set(code, new Map()).get(code)!;
  const count = (counts.get(device) ?? 0) + delta;
  if (count > 0) counts.set(device, count);
  else counts.delete(device);
  if (!counts.size) devices.delete(code);
  push(code);
};
const pending = new Set<string>();
let adminPending = false;
const langs = new WeakMap<WebSocket, Lang>();
const api = (path: string, key = "", method = "GET", lang: Lang = "nb") =>
  fetch(`http://127.0.0.1:${port}/api/rooms/${path}`, {
    method,
    cache: "no-store",
    headers: { "x-admin-key": key, "accept-language": lang },
  });
const adminApi = (key = "", lang: Lang = "nb") =>
  fetch(`http://127.0.0.1:${port}/api/admin`, {
    cache: "no-store",
    headers: { "accept-language": lang, ...(key && { "x-admin-key": key }) },
  });
const view = (code: string, lang: Lang) => api(code, "", "GET", lang).then((r) => r.text());
const hostCount = (code: string, delta: number) => [hosts.set(code, (hosts.get(code) ?? 0) + delta), push(code), pushAdmin()];

const push = (code: string) => {
  if (pending.has(code) || !rooms.get(code)?.size) return;
  pending.add(code);
  setTimeout(async () => {
    pending.delete(code);
    const bodies = new Map<Lang, Promise<string | undefined>>();
    for (const ws of rooms.get(code) ?? []) {
      const lang = langs.get(ws) ?? "nb";
      if (!bodies.has(lang))
        bodies.set(
          lang,
          view(code, lang).catch(() => undefined),
        );
      const body = await bodies.get(lang);
      if (body && ws.readyState === ws.OPEN) ws.send(body);
    }
  }, 50);
};

const pushAdmin = () => {
  if (adminPending || !admins.size) return;
  adminPending = true;
  setTimeout(async () => {
    adminPending = false;
    const res = await adminApi(process.env.MASTER_ADMIN_KEY?.trim() ?? "").catch(() => undefined);
    const body = res?.ok ? await res.text() : undefined;
    if (body) for (const ws of admins) if (ws.readyState === ws.OPEN) ws.send(body);
  }, 50);
};

changes.on("change", (key: string) => {
  if (key.startsWith("room:")) push(key.split(":")[1]);
  else if (key.startsWith("friends:")) for (const code of rooms.keys()) push(code);
  pushAdmin();
});

const wss = new WebSocketServer({ noServer: true });
const alive = new WeakSet<WebSocket>();
const track = (ws: WebSocket) => [alive.add(ws), ws.on("pong", () => alive.add(ws))];
setInterval(() => {
  for (const ws of wss.clients) {
    if (!alive.has(ws)) ws.terminate();
    else [alive.delete(ws), ws.ping()];
  }
}, 15_000);

const server = createServer((req, res) => handle(req, res));
server.on("upgrade", (req, socket, head) => {
  const lang = langOf(req.headers["accept-language"]);
  if (req.url === "/api/admin/ws") {
    return wss.handleUpgrade(req, socket, head, (ws) => {
      track(ws);
      ws.on("message", async (key) => {
        const res = await adminApi(String(key), lang).catch(() => undefined);
        if (!res || ws.readyState !== ws.OPEN) return;
        const body = await res.text();
        if (res.ok) {
          admins.add(ws);
          ws.send(body);
        } else {
          admins.delete(ws);
          ws.send(JSON.stringify({ status: res.status, error: (JSON.parse(body) as { error?: string }).error ?? "Feil" }));
        }
      });
      ws.on("close", () => admins.delete(ws));
    });
  }
  const code = req.url?.match(/^\/api\/rooms\/(\w+)\/ws(\?|$)/)?.[1]?.toUpperCase();
  if (!code) return upgrade(req, socket, head);
  const device = new URL(req.url!, "http://localhost").searchParams.get("device");
  wss.handleUpgrade(req, socket, head, async (ws) => {
    track(ws);
    langs.set(ws, lang);
    const sockets = rooms.get(code) ?? new Set();
    rooms.set(code, sockets.add(ws));
    if (device) deviceCount(code, device, 1);
    let host = false;
    let authenticating = false;
    let scraper: { current?: string; at: number } | undefined;
    let latestCurrent: string | undefined;
    ws.on("message", async (raw) => {
      const text = String(raw);
      if (text.startsWith("{")) {
        let msg: { key?: string; current?: string };
        try {
          msg = JSON.parse(text) as { key?: string; current?: string };
        } catch {
          return;
        }
        latestCurrent = msg.current;
        if (scraper) {
          scraper.current = msg.current;
          scraper.at = Date.now();
          return void [push(code), pushAdmin()];
        }
        if (host || authenticating || !msg.key) return;
        authenticating = true;
        const ok = await api(`${code}/import`, msg.key, "HEAD").then(
          (r) => r.ok,
          () => false,
        );
        authenticating = false;
        if (!ok || ws.readyState !== ws.OPEN) return;
        scraper = { current: latestCurrent, at: Date.now() };
        (scrapers.get(code) ?? scrapers.set(code, new Set()).get(code)!).add(scraper);
        return void [push(code), pushAdmin()];
      }
      if (host || scraper || authenticating) return;
      authenticating = true;
      const ok = await api(`${code}/import`, text).then(
        (r) => r.ok,
        () => false,
      );
      authenticating = false;
      if (ok && ws.readyState === ws.OPEN) {
        host = true;
        hostCount(code, 1);
      }
    });
    ws.on("close", () => {
      sockets.delete(ws);
      if (!sockets.size) rooms.delete(code);
      if (device) deviceCount(code, device, -1);
      if (host) hostCount(code, -1);
      if (scraper) {
        const set = scrapers.get(code);
        set?.delete(scraper);
        if (!set?.size) scrapers.delete(code);
        push(code);
        pushAdmin();
      }
    });
    const body = await view(code, lang).catch(() => undefined);
    if (body && ws.readyState === ws.OPEN) ws.send(body);
  });
});
server.listen(port, hostname, () => console.log(`Ready on http://${hostname}:${port}`));
