/**
 * In-memory stand-in for the subset of the `redis` client that the GraphQL
 * services call (cache, rate limiter, health checks). Lets integration tests
 * run without a Redis server (#1929).
 *
 * TTLs are evaluated against an injectable clock so tests stay deterministic:
 * pass `now` to control time instead of reading the wall clock.
 */

export interface FakeRedisOptions {
  /** Clock in milliseconds. Defaults to Date.now. Override in tests. */
  now?: () => number;
}

export interface FakeRedis {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<"OK">;
  setEx(key: string, seconds: number, value: string): Promise<"OK">;
  del(keys: string | string[]): Promise<number>;
  exists(keys: string | string[]): Promise<number>;
  keys(pattern: string): Promise<string[]>;
  incrBy(key: string, amount: number): Promise<number>;
  dbSize(): Promise<number>;
  flushDb(): Promise<"OK">;
  info(section?: string): Promise<string>;
  ping(): Promise<"PONG">;
  /** Test helper: number of live (non-expired) keys. Same as dbSize(). */
  readonly size: number;
}

interface Entry {
  value: string;
  /** Absolute expiry in ms, or undefined for keys without TTL. */
  expiresAt?: number;
}

/** Converts a Redis glob (`*` and `?` only) into an anchored RegExp. */
function globToRegExp(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  const source = escaped.replace(/\*/g, ".*").replace(/\?/g, ".");
  return new RegExp(`^${source}$`);
}

export function createFakeRedis(options: FakeRedisOptions = {}): FakeRedis {
  const now = options.now ?? Date.now;
  const store = new Map<string, Entry>();

  /** Returns the live entry for a key, evicting it if expired. */
  const live = (key: string): Entry | undefined => {
    const entry = store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt !== undefined && entry.expiresAt <= now()) {
      store.delete(key);
      return undefined;
    }
    return entry;
  };

  const liveKeys = (): string[] => {
    for (const key of [...store.keys()]) live(key);
    return [...store.keys()];
  };

  const toList = (keys: string | string[]): string[] =>
    Array.isArray(keys) ? keys : [keys];

  return {
    async get(key) {
      return live(key)?.value ?? null;
    },

    async set(key, value) {
      store.set(key, { value });
      return "OK";
    },

    async setEx(key, seconds, value) {
      store.set(key, { value, expiresAt: now() + seconds * 1000 });
      return "OK";
    },

    async del(keys) {
      let removed = 0;
      for (const key of toList(keys)) {
        if (live(key)) {
          store.delete(key);
          removed++;
        }
      }
      return removed;
    },

    async exists(keys) {
      return toList(keys).filter((key) => live(key) !== undefined).length;
    },

    async keys(pattern) {
      const re = globToRegExp(pattern);
      return liveKeys().filter((key) => re.test(key));
    },

    async incrBy(key, amount) {
      const current = Number(live(key)?.value ?? "0");
      const next = current + amount;
      const expiresAt = live(key)?.expiresAt;
      store.set(key, { value: String(next), expiresAt });
      return next;
    },

    async dbSize() {
      return liveKeys().length;
    },

    async flushDb() {
      store.clear();
      return "OK";
    },

    async info(section) {
      const count = liveKeys().length;
      const header = section ? `# ${section}` : "# Keyspace";
      return `${header}\r\ndb0:keys=${count},expires=0,avg_ttl=0\r\n`;
    },

    async ping() {
      return "PONG";
    },

    get size() {
      return liveKeys().length;
    },
  };
}
