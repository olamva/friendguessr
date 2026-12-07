import type { EventEmitter } from "node:events";
import { DatabaseSync } from "node:sqlite";

const TTL = 24 * 60 * 60 * 1000;

const db = ((globalThis as { storeDb?: DatabaseSync }).storeDb ??= new DatabaseSync(process.env.STORE_PATH ?? ":memory:"));
db.exec("CREATE TABLE IF NOT EXISTS kv (key TEXT, field TEXT, value TEXT, expires INTEGER, PRIMARY KEY (key, field))");

const write = (key: string, field: string, value: string) => {
  db.prepare("DELETE FROM kv WHERE expires < ?").run(Date.now());
  db.prepare("INSERT OR REPLACE INTO kv VALUES (?, ?, ?, ?)").run(key, field, value, Date.now() + TTL);
  (globalThis as { roomChanges?: EventEmitter }).roomChanges?.emit("change", key);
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
  set: async (key: string, value: string) => write(key, "", value),
  hset: async (key: string, field: string, value: string) => write(key, field, value),
  hgetall: async (key: string) => Object.fromEntries(rows(key).flatMap((r) => (r.field ? [[r.field, r.value]] : []))),
  scan: async (prefix: string): Promise<StoreEntry[]> =>
    (
      db
        .prepare("SELECT key, value, expires FROM kv WHERE substr(key, 1, ?) = ? AND field = '' AND expires > ?")
        .all(prefix.length, prefix, Date.now()) as { key: string; value: string; expires: number }[]
    ).map((r) => ({ key: r.key, value: r.value, updatedAt: r.expires - TTL })),
  delPrefix: async (prefix: string) => {
    db.prepare("DELETE FROM kv WHERE key = ? OR substr(key, 1, ?) = ?").run(prefix, prefix.length + 1, `${prefix}:`);
    (globalThis as { roomChanges?: EventEmitter }).roomChanges?.emit("change", prefix);
  },
};
