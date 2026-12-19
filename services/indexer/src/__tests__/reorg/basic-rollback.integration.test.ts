/**
 * Reorg: basic rollback (#1169).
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
  ledgerFromId,
  makeLedgerEvents,
  silentLogger,
} from "../../../test/harness/reorg-fixtures.js";

let harness: ReorgSimulator;

beforeEach(() => {
  harness = new ReorgSimulator(new EventStore(silentLogger));
});

// ---------------------------------------------------------------------------
// 1. Basic rollback correctness
// ---------------------------------------------------------------------------

describe("Reorg simulation — basic rollback (#1169)", () => {
  it("rolls back events from the orphaned ledger and leaves earlier events intact", () => {
    // Ingest ledgers 10, 11, 12 (3 donation events each)
    for (let ledger = 10; ledger <= 12; ledger++) {
      harness.ingest([
        makeLedgerEvents(ledger, CONTRACT_A, "donation", 3, 1_700_000_000),
      ]);
    }

    expect(harness.store.getCount()).toBe(9);

    // Reorg: ledgers 11 and 12 are orphaned
    const removed = harness.rollback(11);

    // Six events (from ledgers 11 and 12) should have been removed
    expect(removed).toHaveLength(6);
    // Three events (ledger 10) should remain
    expect(harness.store.getCount()).toBe(3);
    for (const id of removed) {
      expect(ledgerFromId(id)).toBeGreaterThanOrEqual(11);
    }

    // Verify surviving events are all from ledger 10
    const surviving = harness.store.getAllEvents(100);
    for (const e of surviving) {
      expect(ledgerFromId(e.id)).toBe(10);
    }
  });

  it("rolling back from the first ledger clears the store completely", () => {
    harness.ingest([
      makeLedgerEvents(5, CONTRACT_A, "campaign", 2, 1_700_000_000),
    ]);
    expect(harness.store.getCount()).toBe(2);

    harness.rollback(5);

    expect(harness.store.getCount()).toBe(0);
  });

  it("rolling back a ledger that was never ingested is a no-op", () => {
    harness.ingest([
      makeLedgerEvents(1, CONTRACT_A, "donation", 2, 1_700_000_000),
    ]);

    harness.rollback(999); // nothing to remove

    expect(harness.store.getCount()).toBe(2);
  });

  it("rollback with no prior events is a no-op", () => {
    expect(harness.store.getCount()).toBe(0);
    const removed = harness.rollback(1);
    expect(removed).toHaveLength(0);
    expect(harness.store.getCount()).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 2. Replay correctness
// ---------------------------------------------------------------------------
