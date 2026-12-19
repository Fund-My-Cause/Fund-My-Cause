/**
 * Reorg: secondary index consistency (#1169).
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
  mkEventId,
  silentLogger,
} from "../../../test/harness/reorg-fixtures.js";

let harness: ReorgSimulator;

beforeEach(() => {
  harness = new ReorgSimulator(new EventStore(silentLogger));
});

// ---------------------------------------------------------------------------
// 5. Index consistency after reorg (secondary indexes must stay coherent)
// ---------------------------------------------------------------------------

describe("Reorg simulation — secondary index consistency (#1169)", () => {
  it("secondary indexes remain consistent after rollback + replay", () => {
    harness.store.enableIndexes();

    harness.ingest([
      makeLedgerEvents(70, CONTRACT_A, "donation", 4, 1_700_000_000),
    ]);

    expect(harness.store.verifyIndexes()).toBe(true);

    harness.rollback(70);

    // After rollback indexes should still be valid (empty but consistent)
    expect(harness.store.verifyIndexes()).toBe(true);

    harness.replay([
      makeLedgerEvents(70, CONTRACT_A, "donation", 3, 1_700_070_000),
    ]);

    expect(harness.store.verifyIndexes()).toBe(true);
    expect(harness.store.getCount()).toBe(3);
  });

  it("queryByContract uses indexes correctly after a reorg when indexes are enabled", () => {
    harness.store.enableIndexes();

    harness.ingest([
      makeLedgerEvents(80, CONTRACT_A, "donation", 3, 1_700_000_000),
      makeLedgerEvents(81, CONTRACT_A, "donation", 2, 1_700_000_000),
    ]);

    harness.rollback(81);

    // Replay with different data
    const canonical81: IndexerEvent[] = [
      {
        id: mkEventId(81, CONTRACT_A, "donation", 0),
        timestamp: 1_700_081_000,
        type: "donation",
        contractId: CONTRACT_A,
        data: { canonical: true },
      },
    ];
    harness.replay([canonical81]);

    const results = harness.store.queryByContract(CONTRACT_A);
    expect(results).toHaveLength(4); // 3 from ledger 80 + 1 canonical ledger 81

    // The replayed event must be the canonical one
    const event81 = results.find(
      (e) => e.id === mkEventId(81, CONTRACT_A, "donation", 0),
    );
    expect(event81?.data?.canonical).toBe(true);
  });
});
