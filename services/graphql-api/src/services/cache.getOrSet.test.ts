/**
 * Read-through cache guards (#1700). A hit returns the stored value without
 * calling the loader, and a miss loads once and stores with the given TTL.
 */

import { describe, it, expect, vi } from "vitest";
import { CacheService } from "./cache.js";

function fakeRedis(stored: string | null) {
  return {
    get: vi.fn().mockResolvedValue(stored),
    setEx: vi.fn().mockResolvedValue("OK"),
  };
}

describe("CacheService.getOrSet (#1700)", () => {
  it("returns the cached value without calling the loader on a hit", async () => {
    const redis = fakeRedis(JSON.stringify({ title: "cached" }));
    const load = vi.fn();
    const cache = new CacheService(redis as never);

    await expect(cache.getOrSet("campaign:c1", 60, load)).resolves.toEqual({
      title: "cached",
    });
    expect(load).not.toHaveBeenCalled();
    expect(redis.setEx).not.toHaveBeenCalled();
  });

  it("loads and stores the value with the TTL on a miss", async () => {
    const redis = fakeRedis(null);
    const cache = new CacheService(redis as never);

    const value = await cache.getOrSet("campaign:c2", 300, async () => ({
      title: "fresh",
    }));

    expect(value).toEqual({ title: "fresh" });
    expect(redis.setEx).toHaveBeenCalledWith(
      "campaign:c2",
      300,
      JSON.stringify({ title: "fresh" }),
    );
  });

  it("uses the injected fake Redis instance and tolerates Redis read failures", async () => {
    const redis = fakeRedis(null);
    redis.get.mockRejectedValue(new Error("connection unavailable"));
    const cache = new CacheService(redis as never);
    const load = vi.fn().mockResolvedValue({ title: "loaded" });

    await expect(cache.getOrSet("campaign:c3", 90, load)).resolves.toEqual({
      title: "loaded",
    });

    expect(load).toHaveBeenCalledOnce();
    expect(redis.setEx).toHaveBeenCalledWith(
      "campaign:c3",
      90,
      JSON.stringify({ title: "loaded" }),
    );
  });

  it("does not share Redis fakes between cache instances", async () => {
    const firstRedis = fakeRedis(JSON.stringify("first"));
    const secondRedis = fakeRedis(JSON.stringify("second"));
    const first = new CacheService(firstRedis as never);
    const second = new CacheService(secondRedis as never);

    await expect(first.get<string>("key")).resolves.toBe("first");
    await expect(second.get<string>("key")).resolves.toBe("second");
    expect(firstRedis.get).toHaveBeenCalledOnce();
    expect(secondRedis.get).toHaveBeenCalledOnce();
  });
});
