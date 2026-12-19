/**
 * Event ingestion: achievement events (#938).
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
  ingestBatches,
} from "../../../test/harness/ingestion-fixtures.js";

const silentLogger = pino({ level: "silent" });

let store: EventStore;

beforeEach(() => {
  store = new EventStore(silentLogger);
});

describe("Event ingestion integration — achievement events (#938)", () => {
  it("ingests achievement events and queries them by type", async () => {
    await ingestBatches(store, [horizonFixtures.achievement]);

    expect(store.getCount()).toBe(2);
    const results = store.queryByType("achievement");
    expect(results).toHaveLength(2);
  });

  it("stores achievement badge data faithfully", async () => {
    await ingestBatches(store, [horizonFixtures.achievement]);

    const contractA = store.queryByContract(CONTRACT_A);
    expect(contractA).toHaveLength(1);
    expect(contractA[0]?.data?.badge).toBe("pioneer");
    expect(contractA[0]?.data?.achievement_type).toBe("first_contribution");
  });
});
