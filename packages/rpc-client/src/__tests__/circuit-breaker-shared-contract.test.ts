import { describe, expect, it } from "vitest";
import { CircuitBreaker as RpcCircuitBreaker } from "../circuit-breaker.js";
import { CircuitBreaker as SharedCircuitBreaker } from "@fund-my-cause/shared-utils";

describe("rpc-client circuit breaker shared contract (#1870)", () => {
  it("exports the same circuit breaker implementation as shared-utils", () => {
    expect(RpcCircuitBreaker).toBe(SharedCircuitBreaker);
  });

  it("uses configured failure thresholds and injected clocks", async () => {
    let now = 1_000;
    const breaker = new RpcCircuitBreaker({
      failureThreshold: 2,
      cooldownMs: 500,
      now: () => now,
    });
    const fail = () => Promise.reject(new Error("rpc unavailable"));

    await breaker.call(fail).catch(() => undefined);
    expect(breaker.currentState).toBe("CLOSED");
    await breaker.call(fail).catch(() => undefined);
    expect(breaker.currentState).toBe("OPEN");

    now += 500;
    expect(breaker.currentState).toBe("HALF_OPEN");
  });
});
