/**
 * Event ingestion: mixed event stream (#938).
 *
 * Split from ingestion.integration.test.ts by scenario (#1930). Shared fixtures
 * and the fixed clock live in test/harness/ingestion-fixtures.ts.
 */
import { describe, it, expect, beforeEach } from "vitest";
import pino from "pino";
import { EventStore } from "../../event-store.js";
import {
  horizonFixtures,
  ingestBatches,
} from "../../../test/harness/ingestion-fixtures.js";

const silentLogger = pino({ level: "silent" });

let store: EventStore;

beforeEach(() => {
  store = new EventStore(silentLogger);
});

describe("Event ingestion integration — mixed event stream (#938)", () => {
  it("stores all event types together and the total count is correct", async () => {
    const allBatches = [
      horizonFixtures.campaign,
      horizonFixtures.donation,
      horizonFixtures.achievement,
    ];
    await ingestBatches(store, allBatches);

    const expectedTotal =
      horizonFixtures.campaign.length +
      horizonFixtures.donation.length +
      horizonFixtures.achievement.length;

    expect(store.getCount()).toBe(expectedTotal);
  });

  it("type queries return only the requested event type", async () => {
    await ingestBatches(store, [
      horizonFixtures.campaign,
      horizonFixtures.donation,
      horizonFixtures.achievement,
    ]);

    expect(store.queryByType("campaign")).toHaveLength(
      horizonFixtures.campaign.length,
    );
    expect(store.queryByType("donation")).toHaveLength(
      horizonFixtures.donation.length,
    );
    expect(store.queryByType("achievement")).toHaveLength(
      horizonFixtures.achievement.length,
    );
  });

  it("multi-batch streaming produces the same state as a single-batch ingest", async () => {
    const storeB = new EventStore(silentLogger);
    const allEvents = [
      ...horizonFixtures.campaign,
      ...horizonFixtures.donation,
      ...horizonFixtures.achievement,
    ];

    // Multi-batch (one event per tick)
    await ingestBatches(
      store,
      allEvents.map((e) => [e]),
    );

    // Single batch
    storeB.addEvents(allEvents);

    expect(store.getCount()).toBe(storeB.getCount());
    expect(
      store
        .getAllEvents(100)
        .map((e) => e.id)
        .sort(),
    ).toEqual(
      storeB
        .getAllEvents(100)
        .map((e) => e.id)
        .sort(),
    );
  });
});
