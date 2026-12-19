/**
 * Reorg: replay after rollback (#1169).
 *
 * Split from reorg.integration.test.ts by scenario (#1930). Shared helpers live in
 * ../../../test/harness/reorg-fixtures.js.
 */
import { describe, it, expect, beforeEach } from "vitest";
import pino from "pino";
import { EventStore } from "../../event-store.js";
import {
  CONTRACT_A,
  CONTRACT_B,
  ReorgSimulator,
  makeLedgerEvents,
  mkEventId,
  silentLogger,
} from "../../../test/harness/reorg-fixtures.js";

let harness: ReorgSimulator;

beforeEach(() => {
  harness = new ReorgSimulator(new EventStore(silentLogger));
});

describe("Reorg simulation — replay after rollback (#1169)", () => {
  it("replays canonical events after rolling back orphaned ones", () => {
    // Original chain: ledger 10 (canonical), ledger 11 (will be orphaned)
    harness.ingest([
      makeLedgerEvents(10, CONTRACT_A, "donation", 2, 1_700_000_000),
      makeLedgerEvents(11, CONTRACT_A, "donation", 2, 1_700_000_000),
    ]);

    expect(harness.store.getCount()).toBe(4);

    // Reorg: ledger 11 is orphaned
    harness.rollback(11);
    expect(harness.store.getCount()).toBe(2);

    // Replay: new canonical ledger 11 with different events
    const canonicalLedger11 = [
      {
        id: mkEventId(11, CONTRACT_A, "donation", 0),
        timestamp: 1_700_011_000,
        type: "donation",
        contractId: CONTRACT_A,
        data: { ledger: 11, canonical: true, amount: "999999999" },
      } satisfies IndexerEvent,
    ];
    harness.replay([canonicalLedger11]);

    // Total: 2 from ledger 10 + 1 from canonical ledger 11
    expect(harness.store.getCount()).toBe(3);

    // The replacement event must be the canonical version (not the orphaned one)
    const stored = harness.store.queryByContract(CONTRACT_A);
    const replayedEvent = stored.find(
      (e) => e.id === mkEventId(11, CONTRACT_A, "donation", 0),
    );
    expect(replayedEvent).toBeDefined();
    expect(replayedEvent?.data?.canonical).toBe(true);
    expect(replayedEvent?.data?.amount).toBe("999999999");
  });

  it("replayed events are queryable by contract and type", () => {
    harness.ingest([
      makeLedgerEvents(20, CONTRACT_B, "campaign", 1, 1_700_000_000),
      makeLedgerEvents(21, CONTRACT_B, "donation", 3, 1_700_000_000),
    ]);

    harness.rollback(21);

    // Replay ledger 21 with 2 replacement donation events
    harness.replay([
      makeLedgerEvents(21, CONTRACT_B, "donation", 2, 1_700_021_000),
    ]);

    const byContract = harness.store.queryByContract(CONTRACT_B);
    const byType = harness.store.queryByType("donation");

    // 1 campaign + 2 replacement donations = 3 total
    expect(harness.store.getCount()).toBe(3);
    expect(byContract).toHaveLength(3);
    expect(byType).toHaveLength(2);
  });

  it("state after rollback + replay equals a direct ingest of canonical events", () => {
    const storeB = new EventStore(silentLogger);
    const harnessB = new ReorgSimulator(storeB);

    // Both stores start with the same pre-reorg events for ledger 10
    const ledger10 = makeLedgerEvents(
      10,
      CONTRACT_A,
      "donation",
      3,
      1_700_000_000,
    );
    harness.ingest([ledger10]);
    harnessB.ingest([ledger10]);

    // Store A: ingests orphaned ledger 11, then rolls back, then replays canonical
    const orphaned11 = makeLedgerEvents(
      11,
      CONTRACT_A,
      "donation",
      4,
      1_700_011_000,
    );
    const canonical11 = makeLedgerEvents(
      11,
      CONTRACT_A,
      "donation",
      2,
      1_700_011_500,
    );

    harness.ingest([orphaned11]);
    harness.rollback(11);
    harness.replay([canonical11]);

    // Store B: only ever saw the canonical chain (no reorg)
    harnessB.ingest([canonical11]);

    expect(harness.snapshot()).toEqual(harnessB.snapshot());
    expect(harness.store.getCount()).toBe(harnessB.store.getCount());
  });
});
