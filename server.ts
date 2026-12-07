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
const pending = new Set<string>();
const view = (code: string) => fetch(`http://127.0.0.1:${port}/api/rooms/${code}`, { cache: "no-store" }).then((r) => r.text());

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
    ws.on("close", () => sockets.delete(ws));
    ws.send(await view(code));
  });
});
server.listen(port, hostname, () => console.log(`Ready on http://${hostname}:${port}`));
