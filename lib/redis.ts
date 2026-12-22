import { Redis } from '@upstash/redis';

export interface KvStore {
  get<T = unknown>(key: string): Promise<T | null>;
  set(key: string, value: unknown, opts?: { ex?: number; nx?: boolean }): Promise<'OK' | null>;
  del(...keys: string[]): Promise<number>;
  hget<T = unknown>(key: string, field: string): Promise<T | null>;
  hset(key: string, map: Record<string, unknown>): Promise<number>;
  hdel(key: string, ...fields: string[]): Promise<number>;
  hgetall<T extends Record<string, unknown> = Record<string, unknown>>(key: string): Promise<T | null>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
}

const memStrings = new Map<string, { value: unknown; expiresAt: number | null }>();
const memHashes = new Map<string, Map<string, unknown>>();

function isExpired(entry: { expiresAt: number | null }): boolean {
  return entry.expiresAt !== null && Date.now() >= entry.expiresAt;
}

const memoryStore: KvStore = {
  async get<T = unknown>(key: string): Promise<T | null> {
    const entry = memStrings.get(key);
    if (!entry) return null;
    if (isExpired(entry)) {
      memStrings.delete(key);
      return null;
    }
    return structuredClone(entry.value) as T;
  },
  async set(key: string, value: unknown, opts?: { ex?: number; nx?: boolean }): Promise<'OK' | null> {
    const existing = memStrings.get(key);
    if (existing && isExpired(existing)) {
      memStrings.delete(key);
    }
    if (opts?.nx && memStrings.has(key)) {
      return null;
    }
    const expiresAt = opts?.ex ? Date.now() + opts.ex * 1000 : null;
    memStrings.set(key, { value: structuredClone(value), expiresAt });
    return 'OK';
  },
  async del(...keys: string[]): Promise<number> {
    let removed = 0;
    for (const k of keys) {
      if (memStrings.delete(k)) removed++;
      if (memHashes.delete(k)) removed++;
    }
    return removed;
  },
  async hget<T = unknown>(key: string, field: string): Promise<T | null> {
    const h = memHashes.get(key);
    if (!h || !h.has(field)) return null;
    return structuredClone(h.get(field)) as T;
  },
  async hset(key: string, map: Record<string, unknown>): Promise<number> {
    let h = memHashes.get(key);
    if (!h) {
      h = new Map();
      memHashes.set(key, h);
    }
    let added = 0;
    for (const [f, v] of Object.entries(map)) {
      if (!h.has(f)) added++;
      h.set(f, structuredClone(v));
    }
    return added;
  },
  async hdel(key: string, ...fields: string[]): Promise<number> {
    const h = memHashes.get(key);
    if (!h) return 0;
    let removed = 0;
    for (const f of fields) {
      if (h.delete(f)) removed++;
    }
    return removed;
  },
  async hgetall<T extends Record<string, unknown> = Record<string, unknown>>(
    key: string
  ): Promise<T | null> {
    const h = memHashes.get(key);
    if (!h || h.size === 0) return null;
    const obj: Record<string, unknown> = {};
    for (const [f, v] of h.entries()) {
      obj[f] = structuredClone(v);
    }
    return obj as T;
  },
  async incr(key: string): Promise<number> {
    const existing = memStrings.get(key);
    if (existing && isExpired(existing)) {
      memStrings.delete(key);
    }
    const curr = memStrings.get(key);
    const next = curr && typeof curr.value === 'number' ? curr.value + 1 : 1;
    memStrings.set(key, { value: next, expiresAt: curr?.expiresAt ?? null });
    return next;
  },
  async expire(key: string, seconds: number): Promise<number> {
    const entry = memStrings.get(key);
    if (!entry || isExpired(entry)) return 0;
    entry.expiresAt = Date.now() + seconds * 1000;
    return 1;
  },
};

let cachedRedis: KvStore | null = null;
let initialized = false;

export class RedisNotConfiguredError extends Error {
  constructor() {
    super('Upstash Redis ist nicht konfiguriert. Bitte verbinde die Datenbank in Vercel unter Storage.');
    this.name = 'RedisNotConfiguredError';
  }
}

function cleanEnv(raw: string | undefined): string {
  return (raw ?? '').trim().replace(/^["']+|["']+$/g, '').trim();
}

export function getStore(): KvStore {
  if (initialized && cachedRedis) {
    return cachedRedis;
  }

  const url = cleanEnv(process.env.UPSTASH_REDIS_REST_URL) || cleanEnv(process.env.KV_REST_API_URL);
  const token =
    cleanEnv(process.env.UPSTASH_REDIS_REST_TOKEN) || cleanEnv(process.env.KV_REST_API_TOKEN);

  if (url && token) {
    const client = new Redis({ url, token });
    cachedRedis = {
      get: <T = unknown>(key: string) => client.get<T>(key),
      set: async (key: string, value: unknown, opts?: { ex?: number; nx?: boolean }) => {
        if (opts?.ex && opts?.nx) {
          const res = await client.set(key, value, { ex: opts.ex, nx: true });
          return res === 'OK' ? 'OK' : null;
        }
        if (opts?.ex) {
          await client.set(key, value, { ex: opts.ex });
          return 'OK';
        }
        if (opts?.nx) {
          const res = await client.set(key, value, { nx: true });
          return res === 'OK' ? 'OK' : null;
        }
        await client.set(key, value);
        return 'OK';
      },
      del: (...keys: string[]) => (keys.length > 0 ? client.del(...keys) : Promise.resolve(0)),
      hget: <T = unknown>(key: string, field: string) => client.hget<T>(key, field),
      hset: (key: string, map: Record<string, unknown>) => client.hset(key, map),
      hdel: (key: string, ...fields: string[]) =>
        fields.length > 0 ? client.hdel(key, ...fields) : Promise.resolve(0),
      hgetall: <T extends Record<string, unknown> = Record<string, unknown>>(key: string) =>
        client.hgetall<T>(key),
      incr: (key: string) => client.incr(key),
      expire: (key: string, seconds: number) => client.expire(key, seconds),
    };
    initialized = true;
    return cachedRedis;
  }

  // On Vercel, fail loudly instead of silently losing state across serverless invocations
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
    throw new RedisNotConfiguredError();
  }

  // Local dev preview fallback when no Redis env vars are configured yet
  cachedRedis = memoryStore;
  initialized = true;
  return cachedRedis;
}
