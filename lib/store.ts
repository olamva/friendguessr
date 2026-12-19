import type { EventEmitter } from "node:events";
import { DatabaseSync } from "node:sqlite";
import type { Turn } from "./types";

const DAY = 24 * 60 * 60 * 1000;
const ttl = (key: string) => (key.startsWith("friends:player:") ? 30 * DAY : DAY);

const db = ((globalThis as { storeDb?: DatabaseSync }).storeDb ??= new DatabaseSync(process.env.STORE_PATH ?? ":memory:"));
db.exec("CREATE TABLE IF NOT EXISTS kv (key TEXT, field TEXT, value TEXT, expires INTEGER, PRIMARY KEY (key, field))");
db.exec("CREATE TABLE IF NOT EXISTS rerolls (at INTEGER, room TEXT, turn TEXT)");

export const logReroll = (room: string, turn: Turn) =>
  db.prepare("INSERT INTO rerolls VALUES (?, ?, ?)").run(Date.now(), room, JSON.stringify(turn));

const changed = (key: string) => (globalThis as { roomChanges?: EventEmitter }).roomChanges?.emit("change", key);

const write = (key: string, field: string, value: string, mode = "REPLACE") => {
  db.prepare("DELETE FROM kv WHERE expires < ?").run(Date.now());
  const done = db.prepare(`INSERT OR ${mode} INTO kv VALUES (?, ?, ?, ?)`).run(key, field, value, Date.now() + ttl(key)).changes > 0;
  changed(key);
  return done;
};

const rows = (key: string) =>
  db.prepare("SELECT field, value FROM kv WHERE key = ? AND expires > ?").all(key, Date.now()) as { field: string; value: string }[];

export interface StoreEntry {
  key: string;
  value: string;
  updatedAt: number;
}

export const store = {
  get: async (key: string) => rows(key).find((r) => r.field === "")?.value ?? null,
  set: async (key: string, value: string) => void write(key, "", value),
  hset: async (key: string, field: string, value: string) => void write(key, field, value),
  hsetnx: async (key: string, field: string, value: string) => write(key, field, value, "IGNORE"),
  hdel: async (key: string, field?: string) =>
    void [db.prepare("DELETE FROM kv WHERE key = ?1 AND (?2 IS NULL OR field = ?2)").run(key, field ?? null), changed(key)],
  hgetall: async (key: string) => Object.fromEntries(rows(key).flatMap((r) => (r.field ? [[r.field, r.value]] : []))),
  scan: async (prefix: string): Promise<StoreEntry[]> =>
    (
      db
        .prepare("SELECT key, value, expires FROM kv WHERE substr(key, 1, ?) = ? AND field = '' AND expires > ?")
        .all(prefix.length, prefix, Date.now()) as { key: string; value: string; expires: number }[]
    ).map((r) => ({ key: r.key, value: r.value, updatedAt: r.expires - ttl(r.key) })),
  delPrefix: async (prefix: string) => {
    db.prepare("DELETE FROM kv WHERE key = ? OR substr(key, 1, ?) = ?").run(prefix, prefix.length + 1, `${prefix}:`);
    (globalThis as { roomChanges?: EventEmitter }).roomChanges?.emit("change", prefix);
  },
};
