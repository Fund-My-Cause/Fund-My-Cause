/**
 * Reorg: deep reorgs (#1169).
 *
 * Split from reorg.integration.test.ts by scenario (#1930). Shared helpers live in
 * ../../../test/harness/reorg-fixtures.js.
 */
import { describe, it, expect, beforeEach } from "vitest";
import pino from "pino";
import { EventStore } from "../../event-store.js";
import {
  CONTRACT_A,
  ReorgSimulator,
  makeLedgerEvents,
  silentLogger,
} from "../../../test/harness/reorg-fixtures.js";

let harness: ReorgSimulator;

beforeEach(() => {
  harness = new ReorgSimulator(new EventStore(silentLogger));
});

// ---------------------------------------------------------------------------
// 3. Deep reorgs (multiple consecutive ledgers orphaned)
// ---------------------------------------------------------------------------

describe("Reorg simulation — deep reorgs (#1169)", () => {
  it("handles a 5-ledger deep reorg correctly", () => {
    // Ingest ledgers 100–109 (canonical so far)
    for (let ledger = 100; ledger <= 109; ledger++) {
      harness.ingest([
        makeLedgerEvents(ledger, CONTRACT_A, "donation", 2, 1_700_000_000),
      ]);
    }
    expect(harness.store.getCount()).toBe(20);

    // Deep reorg: ledgers 105–109 are orphaned (5 ledgers deep)
    const removed = harness.rollback(105);
    expect(removed).toHaveLength(10); // 5 ledgers × 2 events
    expect(harness.store.getCount()).toBe(10); // ledgers 100–104 survive

    // Replay 5 canonical replacement ledgers with 1 event each
    for (let ledger = 105; ledger <= 109; ledger++) {
      harness.replay([
        makeLedgerEvents(ledger, CONTRACT_A, "campaign", 1, 1_700_000_000),
      ]);
    }

    expect(harness.store.getCount()).toBe(15); // 10 donations + 5 campaigns

    // Verify correct event types in the store
    const donations = harness.store.queryByType("donation");
    const campaigns = harness.store.queryByType("campaign");
    expect(donations).toHaveLength(10);
    expect(campaigns).toHaveLength(5);
  });

  it("multiple sequential reorgs on the same ledger range converge to canonical state", () => {
    const ledger10 = makeLedgerEvents(
      10,
      CONTRACT_A,
      "donation",
      2,
      1_700_000_000,
    );
    harness.ingest([ledger10]);

    // First fork
    const fork1 = [
      {
        id: "11-donation-0",
        timestamp: 1_700_011_000,
        type: "donation",
        contractId: CONTRACT_A,
        data: { fork: 1 },
      } satisfies IndexerEvent,
    ];
    harness.ingest([fork1]);
    harness.rollback(11);

    // Second fork
    const fork2 = [
      {
        id: "11-donation-0",
        timestamp: 1_700_011_500,
        type: "donation",
        contractId: CONTRACT_A,
        data: { fork: 2 },
      } satisfies IndexerEvent,
    ];
    harness.ingest([fork2]);
    harness.rollback(11);

    // Canonical chain
    const canonical = [
      {
        id: "11-donation-0",
        timestamp: 1_700_012_000,
        type: "donation",
        contractId: CONTRACT_A,
        data: { fork: "canonical" },
      } satisfies IndexerEvent,
    ];
    harness.replay([canonical]);

    expect(harness.store.getCount()).toBe(3); // 2 from ledger 10 + 1 canonical

    const result = harness.store
      .queryByContract(CONTRACT_A)
      .find((e) => e.id === "11-donation-0");
    expect(result?.data?.fork).toBe("canonical");
  });
});
