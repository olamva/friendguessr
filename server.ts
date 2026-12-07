import { EventEmitter } from "node:events";
import { createServer } from "node:http";
import next from "next";
import { WebSocketServer, type WebSocket } from "ws";

const port = Number(process.env.PORT ?? 3000);
const hostname = process.env.HOSTNAME ?? "0.0.0.0";
const changes = ((globalThis as { roomChanges?: EventEmitter }).roomChanges ??= new EventEmitter());

const app = next({ dev: process.env.NODE_ENV !== "production", hostname, port });
await app.prepare();
const handle = app.getRequestHandler();
const upgrade = app.getUpgradeHandler();

const rooms = new Map<string, Set<WebSocket>>();
const hosts = ((globalThis as { roomHosts?: Map<string, number> }).roomHosts ??= new Map());
const pending = new Set<string>();
const api = (path: string, key = "") =>
  fetch(`http://127.0.0.1:${port}/api/rooms/${path}`, { cache: "no-store", headers: { "x-admin-key": key } });
const view = (code: string) => api(code).then((r) => r.text());
const hostCount = (code: string, delta: number) => [hosts.set(code, (hosts.get(code) ?? 0) + delta), push(code)];

const push = (code: string) => {
  if (pending.has(code) || !rooms.get(code)?.size) return;
  pending.add(code);
  setTimeout(async () => {
    pending.delete(code);
    const body = await view(code).catch(() => undefined);
    if (body) for (const ws of rooms.get(code) ?? []) ws.send(body);
  }, 50);
};

changes.on("change", (key: string) => {
  const code = key.split(":")[1];
  push(code);
  if (key.endsWith(":scraper")) setTimeout(() => push(code), 15_100);
});

const wss = new WebSocketServer({ noServer: true });
setInterval(() => wss.clients.forEach((ws) => ws.ping()), 30_000);

const server = createServer((req, res) => handle(req, res));
server.on("upgrade", (req, socket, head) => {
  const code = req.url?.match(/^\/api\/rooms\/(\w+)\/ws$/)?.[1]?.toUpperCase();
  if (!code) return upgrade(req, socket, head);
  wss.handleUpgrade(req, socket, head, async (ws) => {
    const sockets = rooms.get(code) ?? new Set();
    rooms.set(code, sockets.add(ws));
    let host = false;
    ws.once("message", async (key) => {
      host = (await api(`${code}/import`, String(key))).ok;
      if (host && ws.readyState === ws.OPEN) hostCount(code, 1);
      else host = false;
    });
    ws.on("close", () => [sockets.delete(ws), host && hostCount(code, -1)]);
    ws.send(await view(code));
  });
});
server.listen(port, hostname, () => console.log(`Ready on http://${hostname}:${port}`));
