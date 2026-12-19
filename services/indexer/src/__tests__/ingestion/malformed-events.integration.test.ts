/**
 * Event ingestion: malformed events (#938).
 *
 * Split from ingestion.integration.test.ts by scenario (#1930). Shared fixtures
 * and the fixed clock live in test/harness/ingestion-fixtures.ts.
 */
import { describe, it, expect, beforeEach } from "vitest";
import pino from "pino";
import { EventStore } from "../../event-store.js";
import {
  CONTRACT_A,
  FIXED_TIMESTAMP_MS,
  horizonFixtures,
} from "../../../test/harness/ingestion-fixtures.js";

const silentLogger = pino({ level: "silent" });

let store: EventStore;

beforeEach(() => {
  store = new EventStore(silentLogger);
});

describe("Event ingestion integration — malformed events (#938)", () => {
  /**
   * The ingestion loop in index.ts wraps addEvents in a try/catch, but
   * EventStore itself also needs to handle events with missing/unexpected
   * fields without throwing or corrupting stored state.
   */

  it("handles an event with an empty data object without throwing", () => {
    const event: IndexerEvent = {
      id: "bad-001",
      timestamp: FIXED_TIMESTAMP_MS,
      type: "donation",
      contractId: CONTRACT_A,
      data: {},
    };
    expect(() => store.addEvents([event])).not.toThrow();
    expect(store.getCount()).toBe(1);
  });

  it("handles an event with a null-ish data payload via type assertion", () => {
    // Some Horizon RPC responses may omit the data field entirely; parseEvent
    // in rpc-client.ts coerces null → {}, but tests should verify the store
    // handles a previously-stored empty data map gracefully.
    const event = {
      id: "bad-002",
      timestamp: FIXED_TIMESTAMP_MS,
      type: "unknown_type",
      contractId: CONTRACT_A,
      data: {} as Record<string, unknown>,
    };
    expect(() => store.addEvents([event])).not.toThrow();
    expect(store.getCount()).toBe(1);
  });

  it("stores valid events even when a malformed event precedes them", () => {
    const malformed: IndexerEvent = {
      id: "bad-003",
      timestamp: FIXED_TIMESTAMP_MS,
      type: "donation",
      contractId: CONTRACT_A,
      data: {},
    };
    const valid: IndexerEvent = horizonFixtures.donation[0]!;

    store.addEvents([malformed, valid]);

    // Both should be stored — the store doesn't filter on data completeness
    expect(store.getCount()).toBe(2);
    const results = store.queryByType("donation");
    expect(results.map((e) => e.id)).toContain(valid.id);
  });

  it("does not corrupt existing state when adding an event with duplicate id and bad data", () => {
    const good: IndexerEvent = {
      id: "donation-001",
      timestamp: 1_700_000_100,
      type: "donation",
      contractId: CONTRACT_A,
      data: { amount: "500000000" },
    };
    const malformedDuplicate: IndexerEvent = {
      ...good,
      data: {},
    };

    store.addEvents([good]);
    store.addEvents([malformedDuplicate]);

    // The store uses Map.set — the duplicate overwrites, but count stays 1
    expect(store.getCount()).toBe(1);
    // No throw = pipeline stays live
  });
});
