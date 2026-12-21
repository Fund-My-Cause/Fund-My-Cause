/**
 * Consistency suite: Dispatcher routing consistency (#1211).
 *
 * Split from consistency.integration.test.ts (#1930). Shared fixtures and
 * the harness builder live in test/harness/consistency-fixtures.ts.
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  CONTRACT_A,
  CONTRIBUTOR_1,
  CREATOR_A,
  buildTestHarness,
  makeContributeEvent,
  makeInitializeEvent,
  makeWithdrawEvent,
  resetEventSequence,
} from "../../../test/harness/consistency-fixtures.js";

// ---------------------------------------------------------------------------
// Dispatcher routing consistency
// ---------------------------------------------------------------------------

describe("#1211 — Dispatcher routing consistency", () => {
  let h: ReturnType<typeof buildTestHarness>;

  beforeEach(() => {
    resetEventSequence();
    h = buildTestHarness();
  });

  it("a batch with all four event types is stored in full — no events dropped", () => {
    const mixed: IndexerEvent[] = [
      makeInitializeEvent(CONTRACT_A, CREATOR_A, 1_700_000_000_000),
      makeContributeEvent(
        CONTRACT_A,
        CONTRIBUTOR_1,
        "1000000000",
        "1000000000",
        1_700_000_001_000,
      ),
      {
        id: "achievement-001",
        timestamp: 1_700_000_002_000,
        type: "achievement",
        contractId: CONTRACT_A,
        data: {
          contributor: CONTRIBUTOR_1,
          achievement_type: "first_contribution",
          badge: "pioneer",
          points: 100,
        },
      },
      makeWithdrawEvent(CONTRACT_A, CREATOR_A, 1_700_000_003_000),
    ];

    h.dispatcher.dispatch(mixed);
    expect(h.store.getCount()).toBe(mixed.length);
  });

  it("an unknown event type is stored via the fallback repository (no event lost)", () => {
    const unknownEvent: IndexerEvent = {
      id: "unknown-001",
      timestamp: 1_700_000_000_000,
      type: "some_future_event_type_not_yet_handled",
      contractId: CONTRACT_A,
      data: { someField: "someValue" },
    };

    // Must not throw
    expect(() => h.dispatcher.dispatch([unknownEvent])).not.toThrow();
    // Must be stored despite having no registered handler
    expect(h.store.getCount()).toBe(1);
  });

  it("empty dispatch is a no-op and does not corrupt the store", () => {
    h.dispatcher.dispatch([
      makeInitializeEvent(CONTRACT_A, CREATOR_A, 1_700_000_000_000),
    ]);
    const countBefore = h.store.getCount();

    h.dispatcher.dispatch([]); // empty batch

    expect(h.store.getCount()).toBe(countBefore);
  });
});
