import { describe, it, expect } from "vitest";
import { createFakeRedis } from "./fake-redis.js";

/** Builds a fake whose clock the test controls. */
function makeFake() {
  let t = 1_000_000;
  const clock = {
    advance: (ms: number) => {
      t += ms;
    },
  };
  const redis = createFakeRedis({ now: () => t });
  return { redis, clock };
}

describe("createFakeRedis", () => {
  it("stores and reads string values", async () => {
    const { redis } = makeFake();
    expect(await redis.get("missing")).toBeNull();
    await redis.set("a", "1");
    expect(await redis.get("a")).toBe("1");
  });

  it("expires keys written with setEx once the TTL elapses", async () => {
    const { redis, clock } = makeFake();
    await redis.setEx("session", 10, "token");
    clock.advance(9_999);
    expect(await redis.get("session")).toBe("token");
    clock.advance(1);
    expect(await redis.get("session")).toBeNull();
    expect(await redis.exists("session")).toBe(0);
  });

  it("deletes single keys and key lists and reports the count", async () => {
    const { redis } = makeFake();
    await redis.set("a", "1");
    await redis.set("b", "2");
    expect(await redis.del("a")).toBe(1);
    expect(await redis.del(["b", "nope"])).toBe(1);
    expect(await redis.dbSize()).toBe(0);
  });

  it("matches keys with glob patterns, as used by cache invalidation", async () => {
    const { redis } = makeFake();
    await redis.set("campaign:1", "x");
    await redis.set("campaign:2", "y");
    await redis.set("user:1", "z");
    expect((await redis.keys("campaign:*")).sort()).toEqual([
      "campaign:1",
      "campaign:2",
    ]);
    expect(await redis.keys("campaign:?")).toHaveLength(2);
  });

  it("increments counters, preserving an existing TTL", async () => {
    const { redis, clock } = makeFake();
    expect(await redis.incrBy("hits", 1)).toBe(1);
    expect(await redis.incrBy("hits", 2)).toBe(3);

    await redis.setEx("window", 5, "0");
    expect(await redis.incrBy("window", 1)).toBe(1);
    clock.advance(5_000);
    expect(await redis.get("window")).toBeNull();
  });

  it("flushes every key and reports size through dbSize and info", async () => {
    const { redis } = makeFake();
    await redis.set("a", "1");
    await redis.set("b", "2");
    expect(await redis.dbSize()).toBe(2);
    expect(await redis.info("keyspace")).toContain("keys=2");
    expect(await redis.flushDb()).toBe("OK");
    expect(redis.size).toBe(0);
  });

  it("answers ping", async () => {
    const { redis } = makeFake();
    expect(await redis.ping()).toBe("PONG");
  });
});
