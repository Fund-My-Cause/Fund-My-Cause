/**
 * Event ingestion: donation events (#938).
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
  CONTRIBUTOR_1,
  CONTRIBUTOR_2,
  horizonFixtures,
  ingestBatches,
} from "../../../test/harness/ingestion-fixtures.js";

const silentLogger = pino({ level: "silent" });

let store: EventStore;

beforeEach(() => {
  store = new EventStore(silentLogger);
});

describe("Event ingestion integration — donation events (#938)", () => {
  it("ingests donation events across multiple contracts", async () => {
    await ingestBatches(store, [horizonFixtures.donation]);

    expect(store.getCount()).toBe(3);
    const all = store.queryByType("donation");
    expect(all).toHaveLength(3);
  });

  it("stores donation events with correct contributor data", async () => {
    await ingestBatches(store, [horizonFixtures.donation]);

    const contractADonations = store.queryByContract(CONTRACT_A);
    expect(contractADonations).toHaveLength(2);

    // Sorted newest-first (queryByContract sorts desc by timestamp)
    expect(contractADonations[0]?.data?.contributor).toBe(CONTRIBUTOR_2);
    expect(contractADonations[1]?.data?.contributor).toBe(CONTRIBUTOR_1);
  });

  it("donation events for distinct contracts are kept separate", async () => {
    await ingestBatches(store, [horizonFixtures.donation]);

    const contractBDonations = store.queryByContract(CONTRACT_B);
    expect(contractBDonations).toHaveLength(1);
    expect(contractBDonations[0]?.data?.contributor).toBe(CONTRIBUTOR_1);
    expect(contractBDonations[0]?.data?.amount).toBe("2000000000");
  });
});
