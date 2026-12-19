/**
 * Event ingestion: idempotency (#938).
 *
 * Split from ingestion.integration.test.ts by scenario (#1930). Shared fixtures
 * and the fixed clock live in test/harness/ingestion-fixtures.ts.
 */
import { describe, it, expect, beforeEach } from "vitest";
import pino from "pino";
import { EventStore } from "../../event-store.js";
import {
  CONTRACT_A,
  horizonFixtures,
} from "../../../test/harness/ingestion-fixtures.js";

const silentLogger = pino({ level: "silent" });

let store: EventStore;

beforeEach(() => {
  store = new EventStore(silentLogger);
});

describe("Event ingestion integration — idempotency (#938)", () => {
  it("does not double-count events that arrive twice with the same id", async () => {
    const event: IndexerEvent = horizonFixtures.donation[0]!;

    store.addEvents([event]);
    store.addEvents([event]); // duplicate

    expect(store.getCount()).toBe(1);
  });

  it("updating data for an existing id replaces the record", async () => {
    const original: IndexerEvent = {
      id: "donation-001",
      timestamp: 1_700_000_100,
      type: "donation",
      contractId: CONTRACT_A,
      data: { amount: "500000000" },
    };
    const updated: IndexerEvent = {
      ...original,
      data: { amount: "999999999" },
    };

    store.addEvents([original]);
    store.addEvents([updated]);

    expect(store.getCount()).toBe(1);
    const results = store.queryByContract(CONTRACT_A);
    expect(results[0]?.data?.amount).toBe("999999999");
  });
});
