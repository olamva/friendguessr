import { DatabaseSync } from "node:sqlite";

const TTL = 24 * 60 * 60 * 1000;

const db = ((globalThis as { storeDb?: DatabaseSync }).storeDb ??= new DatabaseSync(process.env.STORE_PATH ?? ":memory:"));
db.exec("CREATE TABLE IF NOT EXISTS kv (key TEXT, field TEXT, value TEXT, expires INTEGER, PRIMARY KEY (key, field))");

const write = (key: string, field: string, value: string, mode = "REPLACE") => {
  db.prepare("DELETE FROM kv WHERE expires < ?").run(Date.now());
  return db.prepare(`INSERT OR ${mode} INTO kv VALUES (?, ?, ?, ?)`).run(key, field, value, Date.now() + TTL).changes > 0;
};

const rows = (key: string) =>
  db.prepare("SELECT field, value FROM kv WHERE key = ? AND expires > ?").all(key, Date.now()) as { field: string; value: string }[];

export const store = {
  get: async (key: string) => rows(key).find((r) => r.field === "")?.value ?? null,
  set: async (key: string, value: string) => void write(key, "", value),
  hset: async (key: string, field: string, value: string) => void write(key, field, value),
  hsetnx: async (key: string, field: string, value: string) => write(key, field, value, "IGNORE"),
  hdel: async (key: string, field?: string) =>
    void db.prepare("DELETE FROM kv WHERE key = ?1 AND (?2 IS NULL OR field = ?2)").run(key, field ?? null),
  hgetall: async (key: string) => Object.fromEntries(rows(key).flatMap((r) => (r.field ? [[r.field, r.value]] : []))),
};
