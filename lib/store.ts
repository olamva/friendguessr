import { Redis } from "@upstash/redis";

const TTL = 60 * 60 * 24;

interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  hset(key: string, field: string, value: string): Promise<void>;
  hgetall(key: string): Promise<Record<string, string>>;
}

const redisStore = (redis: Redis): Store => ({
  get: (key) => redis.get<string>(key),
  set: async (key, value) => void (await redis.set(key, value, { ex: TTL })),
  hset: async (key, field, value) =>
    void (await redis
      .pipeline()
      .hset(key, { [field]: value })
      .expire(key, TTL)
      .exec()),
  hgetall: async (key) => (await redis.hgetall<Record<string, string>>(key)) ?? {},
});

const memory = ((globalThis as { memoryStore?: Map<string, unknown> }).memoryStore ??= new Map());
const hash = (key: string) => (memory.get(key) as Record<string, string> | undefined) ?? {};

const memoryStore: Store = {
  get: async (key) => (memory.get(key) as string | undefined) ?? null,
  set: async (key, value) => void memory.set(key, value),
  hset: async (key, field, value) => void memory.set(key, { ...hash(key), [field]: value }),
  hgetall: async (key) => hash(key),
};

export const store: Store = process.env.UPSTASH_REDIS_REST_URL
  ? redisStore(
      new Redis({ url: process.env.UPSTASH_REDIS_REST_URL, token: process.env.UPSTASH_REDIS_REST_TOKEN, automaticDeserialization: false }),
    )
  : memoryStore;
