/**
 * Event ingestion: campaign events (#938).
 *
 * Split from ingestion.integration.test.ts by scenario (#1930). Shared fixtures
 * and the fixed clock live in test/harness/ingestion-fixtures.ts.
 */
import { describe, it, expect, beforeEach } from "vitest";
import pino from "pino";
import { EventStore } from "../../event-store.js";
import {
  CONTRACT_A,
  CONTRACT_B,
  horizonFixtures,
  ingestBatches,
} from "../../../test/harness/ingestion-fixtures.js";

const silentLogger = pino({ level: "silent" });

let store: EventStore;

beforeEach(() => {
  store = new EventStore(silentLogger);
});

describe("Event ingestion integration — campaign events (#938)", () => {
  it("ingests a single campaign event and stores it correctly", async () => {
    await ingestBatches(store, [horizonFixtures.campaign.slice(0, 1)]);

    expect(store.getCount()).toBe(1);
    const results = store.queryByType("campaign");
    expect(results).toHaveLength(1);
    expect(results[0]?.id).toBe("campaign-001");
    expect(results[0]?.contractId).toBe(CONTRACT_A);
    expect(results[0]?.data?.title).toBe("Clean Water Initiative");
  });

  it("ingests multiple campaign events in a single batch", async () => {
    await ingestBatches(store, [horizonFixtures.campaign]);

    expect(store.getCount()).toBe(2);
    const results = store.queryByType("campaign");
    expect(results).toHaveLength(2);
    const ids = results.map((e) => e.id).sort();
    expect(ids).toEqual(["campaign-001", "campaign-002"]);
  });

  it("retrieves campaign events filtered by contractId", async () => {
    await ingestBatches(store, [horizonFixtures.campaign]);

    const contractA = store.queryByContract(CONTRACT_A);
    expect(contractA).toHaveLength(1);
    expect(contractA[0]?.id).toBe("campaign-001");

    const contractB = store.queryByContract(CONTRACT_B);
    expect(contractB).toHaveLength(1);
    expect(contractB[0]?.id).toBe("campaign-002");
  });
});
