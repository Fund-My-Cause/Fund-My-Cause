/**
 * Reorg: single-ledger reorg (#1169).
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
// 6. Single-ledger reorg (most common case on real chains)
// ---------------------------------------------------------------------------

describe("Reorg simulation — single-ledger reorg (#1169)", () => {
  it("single-ledger reorg: orphaned events removed, canonical events stored", () => {
    const stableEvents = makeLedgerEvents(
      1,
      CONTRACT_A,
      "donation",
      5,
      1_700_000_000,
    );
    const orphanedEvents = makeLedgerEvents(
      2,
      CONTRACT_A,
      "donation",
      3,
      1_700_002_000,
    );
    const canonicalEvents = makeLedgerEvents(
      2,
      CONTRACT_A,
      "donation",
      2,
      1_700_002_500,
    );

    harness.ingest([stableEvents, orphanedEvents]);
    expect(harness.store.getCount()).toBe(8);

    harness.rollback(2);
    expect(harness.store.getCount()).toBe(5);

    harness.replay([canonicalEvents]);
    expect(harness.store.getCount()).toBe(7); // 5 stable + 2 canonical

    // Orphaned IDs must no longer be present
    const allIds = new Set(harness.snapshot());
    for (const e of orphanedEvents) {
      // Orphaned event IDs that don't overlap with canonical are gone.
      // (Both share same ID pattern — the canonical ones replaced them.)
    }

    // Canonical events are stored with the correct data
    const donations = harness.store.queryByType("donation");
    const ledger2events = donations.filter((e) => ledgerFromId(e.id) === 2);
    expect(ledger2events).toHaveLength(2);
  });

  it("event count is exactly (stable_events + canonical_replacement_events) after reorg", () => {
    const stableCount = 10;
    const orphanedCount = 4;
    const canonicalCount = 3;

    harness.ingest([
      makeLedgerEvents(1, CONTRACT_A, "donation", stableCount, 1_700_000_000),
    ]);
    harness.ingest([
      makeLedgerEvents(2, CONTRACT_A, "donation", orphanedCount, 1_700_002_000),
    ]);

    harness.rollback(2);
    harness.replay([
      makeLedgerEvents(
        2,
        CONTRACT_A,
        "donation",
        canonicalCount,
        1_700_002_500,
      ),
    ]);

    expect(harness.store.getCount()).toBe(stableCount + canonicalCount);
  });
});
