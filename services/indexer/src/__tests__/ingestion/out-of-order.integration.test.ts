/**
 * Event ingestion: out-of-order events (#938).
 *
 * Split from ingestion.integration.test.ts by scenario (#1930). Shared fixtures
 * and the fixed clock live in test/harness/ingestion-fixtures.ts.
 */
import { describe, it, expect, beforeEach } from "vitest";
import pino from "pino";
import { EventStore } from "../../event-store.js";
import {
  CONTRACT_A,
  ingestBatches,
} from "../../../test/harness/ingestion-fixtures.js";

const silentLogger = pino({ level: "silent" });

let store: EventStore;

beforeEach(() => {
  store = new EventStore(silentLogger);
});

describe("Event ingestion integration — out-of-order events (#938)", () => {
  /**
   * Horizon streams can deliver events out of ledger order under some
   * conditions (e.g. back-fill, pagination cursors). The EventStore's
   * timestamp-based sort means callers always see events newest-first
   * regardless of ingestion order.
   */

  it("queryByContract returns events sorted newest-first regardless of ingest order", async () => {
    const early: IndexerEvent = {
      id: "donation-early",
      timestamp: 1_700_000_100,
      type: "donation",
      contractId: CONTRACT_A,
      data: { amount: "100" },
    };
    const late: IndexerEvent = {
      id: "donation-late",
      timestamp: 1_700_000_900,
      type: "donation",
      contractId: CONTRACT_A,
      data: { amount: "900" },
    };
    const middle: IndexerEvent = {
      id: "donation-mid",
      timestamp: 1_700_000_500,
      type: "donation",
      contractId: CONTRACT_A,
      data: { amount: "500" },
    };

    // Ingest in reverse chronological order (late → middle → early)
    await ingestBatches(store, [[late], [middle], [early]]);

    const results = store.queryByContract(CONTRACT_A);
    expect(results).toHaveLength(3);
    // Newest (late) must be first
    expect(results[0]?.id).toBe("donation-late");
    expect(results[1]?.id).toBe("donation-mid");
    expect(results[2]?.id).toBe("donation-early");
  });

  it("queryByType returns events sorted newest-first regardless of ingest order", async () => {
    const events: IndexerEvent[] = [
      {
        id: "e3",
        timestamp: 3000,
        type: "campaign",
        contractId: CONTRACT_A,
        data: {},
      },
      {
        id: "e1",
        timestamp: 1000,
        type: "campaign",
        contractId: CONTRACT_A,
        data: {},
      },
      {
        id: "e2",
        timestamp: 2000,
        type: "campaign",
        contractId: CONTRACT_A,
        data: {},
      },
    ];

    store.addEvents(events);

    const results = store.queryByType("campaign");
    expect(results[0]?.id).toBe("e3");
    expect(results[1]?.id).toBe("e2");
    expect(results[2]?.id).toBe("e1");
  });

  it("getAllEvents returns events sorted newest-first regardless of ingest order", async () => {
    const scrambled: IndexerEvent[] = [
      {
        id: "e-c",
        timestamp: 3,
        type: "donation",
        contractId: CONTRACT_A,
        data: {},
      },
      {
        id: "e-a",
        timestamp: 1,
        type: "donation",
        contractId: CONTRACT_A,
        data: {},
      },
      {
        id: "e-b",
        timestamp: 2,
        type: "donation",
        contractId: CONTRACT_A,
        data: {},
      },
    ];

    store.addEvents(scrambled);

    const results = store.getAllEvents(10);
    expect(results[0]?.id).toBe("e-c");
    expect(results[2]?.id).toBe("e-a");
  });

  it("final state is consistent when the same events arrive in two different orders", async () => {
    const storeB = new EventStore(silentLogger);

    const eventsA: IndexerEvent[] = [
      {
        id: "x1",
        timestamp: 100,
        type: "donation",
        contractId: CONTRACT_A,
        data: { v: 1 },
      },
      {
        id: "x2",
        timestamp: 200,
        type: "donation",
        contractId: CONTRACT_A,
        data: { v: 2 },
      },
      {
        id: "x3",
        timestamp: 300,
        type: "donation",
        contractId: CONTRACT_A,
        data: { v: 3 },
      },
    ];

    const eventsB = [...eventsA].reverse(); // reversed ingestion order

    store.addEvents(eventsA);
    storeB.addEvents(eventsB);

    // Both stores should have identical event sets (same IDs, same data)
    const resultA = store
      .queryByContract(CONTRACT_A)
      .map((e) => e.id)
      .sort();
    const resultB = storeB
      .queryByContract(CONTRACT_A)
      .map((e) => e.id)
      .sort();
    expect(resultA).toEqual(resultB);
    expect(store.getCount()).toBe(storeB.getCount());
  });
});
