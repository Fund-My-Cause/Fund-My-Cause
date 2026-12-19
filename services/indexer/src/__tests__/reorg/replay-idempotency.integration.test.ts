/**
 * Reorg: replay idempotency (#1169).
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
// 7. Snapshot idempotency — replay of the same events is idempotent
// ---------------------------------------------------------------------------

describe("Reorg simulation — replay idempotency (#1169)", () => {
  it("replaying the same events twice does not create duplicates", () => {
    const events = makeLedgerEvents(
      1,
      CONTRACT_A,
      "donation",
      3,
      1_700_000_000,
    );

    harness.ingest([events]);
    harness.rollback(1);
    harness.replay([events]); // first replay
    harness.replay([events]); // accidental duplicate replay

    // Map-based EventStore is idempotent on event ID
    expect(harness.store.getCount()).toBe(3);
  });
});
