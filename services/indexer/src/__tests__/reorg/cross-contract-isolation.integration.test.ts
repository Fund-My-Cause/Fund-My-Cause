/**
 * Reorg: cross-contract isolation (#1169).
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
  silentLogger,
} from "../../../test/harness/reorg-fixtures.js";

let harness: ReorgSimulator;

beforeEach(() => {
  harness = new ReorgSimulator(new EventStore(silentLogger));
});

// ---------------------------------------------------------------------------
// 4. Event integrity — no cross-contract contamination
// ---------------------------------------------------------------------------

describe("Reorg simulation — cross-contract isolation (#1169)", () => {
  it("rolling back CONTRACT_A events leaves CONTRACT_B events untouched", () => {
    harness.ingest([
      makeLedgerEvents(50, CONTRACT_A, "donation", 3, 1_700_000_000),
      makeLedgerEvents(50, CONTRACT_B, "campaign", 2, 1_700_000_000),
    ]);

    // Mix events from both contracts in ledger 51
    harness.ingest([
      makeLedgerEvents(51, CONTRACT_A, "donation", 2, 1_700_000_000),
      makeLedgerEvents(51, CONTRACT_B, "donation", 4, 1_700_000_000),
    ]);

    expect(harness.store.getCount()).toBe(11);

    // Roll back ledger 51 (affects both contracts equally — reorgs are chain-wide)
    harness.rollback(51);

    expect(harness.store.getCount()).toBe(5);

    // CONTRACT_A: 3 donation events from ledger 50 remain
    expect(harness.store.queryByContract(CONTRACT_A)).toHaveLength(3);
    // CONTRACT_B: 2 campaign events from ledger 50 remain
    expect(harness.store.queryByContract(CONTRACT_B)).toHaveLength(2);
  });

  it("replaying only CONTRACT_A events after a reorg does not affect CONTRACT_B", () => {
    harness.ingest([
      makeLedgerEvents(60, CONTRACT_A, "donation", 2, 1_700_000_000),
      makeLedgerEvents(60, CONTRACT_B, "campaign", 2, 1_700_000_000),
      makeLedgerEvents(61, CONTRACT_A, "donation", 3, 1_700_000_000),
      makeLedgerEvents(61, CONTRACT_B, "campaign", 3, 1_700_000_000),
    ]);

    harness.rollback(61);

    // Replay only CONTRACT_A events for ledger 61
    harness.replay([
      makeLedgerEvents(61, CONTRACT_A, "donation", 1, 1_700_061_000),
    ]);

    // CONTRACT_A: 2 (ledger 60) + 1 (replayed ledger 61)
    expect(harness.store.queryByContract(CONTRACT_A)).toHaveLength(3);
    // CONTRACT_B: 2 (ledger 60) only — ledger 61 was not replayed
    expect(harness.store.queryByContract(CONTRACT_B)).toHaveLength(2);
  });
});
