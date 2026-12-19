/**
 * Consistency suite: Cross-campaign isolation (#1211).
 *
 * Split from consistency.integration.test.ts (#1930). Shared fixtures and
 * the harness builder live in test/harness/consistency-fixtures.ts.
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  CONTRACT_A,
  CONTRACT_B,
  CONTRIBUTOR_1,
  CONTRIBUTOR_2,
  CREATOR_A,
  CREATOR_B,
  buildTestHarness,
  makeContributeEvent,
  makeInitializeEvent,
  resetEventSequence,
} from "../../../test/harness/consistency-fixtures.js";

// ---------------------------------------------------------------------------
// Cross-campaign isolation — no state leakage between contracts
// ---------------------------------------------------------------------------

describe("#1211 — Cross-campaign isolation", () => {
  let h: ReturnType<typeof buildTestHarness>;

  beforeEach(() => {
    resetEventSequence();
    h = buildTestHarness();
  });

  it("events from two campaigns remain fully isolated after concurrent ingestion", () => {
    let tsA = 1_700_000_000_000;
    let tsB = 1_700_000_000_000;

    // Initialize both campaigns simultaneously
    h.dispatcher.dispatch([
      makeInitializeEvent(CONTRACT_A, CREATOR_A, tsA),
      makeInitializeEvent(CONTRACT_B, CREATOR_B, tsB),
    ]);

    // Interleaved contributions
    h.dispatcher.dispatch([
      makeContributeEvent(
        CONTRACT_A,
        CONTRIBUTOR_1,
        "1000000000",
        "1000000000",
        tsA + 1_000,
      ),
      makeContributeEvent(
        CONTRACT_B,
        CONTRIBUTOR_2,
        "2000000000",
        "2000000000",
        tsB + 1_000,
      ),
    ]);
    h.dispatcher.dispatch([
      makeContributeEvent(
        CONTRACT_A,
        CONTRIBUTOR_2,
        "500000000",
        "1500000000",
        tsA + 2_000,
      ),
    ]);

    const eventsA = h.store.queryByContract(CONTRACT_A);
    const eventsB = h.store.queryByContract(CONTRACT_B);

    // A: 1 init + 2 contributions
    expect(eventsA).toHaveLength(3);
    // B: 1 init + 1 contribution
    expect(eventsB).toHaveLength(2);

    // None of B's events should appear in A's result set, and vice versa.
    for (const e of eventsA) {
      expect(e.contractId).toBe(CONTRACT_A);
    }
    for (const e of eventsB) {
      expect(e.contractId).toBe(CONTRACT_B);
    }
  });

  it("total event count is the sum of both campaigns' events (no merging)", () => {
    h.dispatcher.dispatch([
      makeInitializeEvent(CONTRACT_A, CREATOR_A, 1_700_000_000_000),
      makeInitializeEvent(CONTRACT_B, CREATOR_B, 1_700_000_000_000),
    ]);
    h.dispatcher.dispatch([
      makeContributeEvent(
        CONTRACT_A,
        CONTRIBUTOR_1,
        "1000000000",
        "1000000000",
        1_700_000_001_000,
      ),
      makeContributeEvent(
        CONTRACT_B,
        CONTRIBUTOR_2,
        "2000000000",
        "2000000000",
        1_700_000_001_000,
      ),
    ]);

    // 2 inits + 2 contributions = 4 total
    expect(h.store.getCount()).toBe(4);
  });
});
