/**
 * Consistency suite: Phase 1 — campaign initialization (#1211).
 *
 * Split from consistency.integration.test.ts (#1930). Shared fixtures and
 * the harness builder live in test/harness/consistency-fixtures.ts.
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  CONTRACT_A,
  CONTRACT_B,
  CONTRACT_STATE_A,
  CREATOR_A,
  CREATOR_B,
  buildTestHarness,
  makeInitializeEvent,
  resetEventSequence,
} from "../../../test/harness/consistency-fixtures.js";

// ---------------------------------------------------------------------------
// Phase 1 — Campaign initialization
// ---------------------------------------------------------------------------

describe("#1211 — Phase 1: campaign initialization consistency", () => {
  let h: ReturnType<typeof buildTestHarness>;

  beforeEach(() => {
    resetEventSequence();
    h = buildTestHarness();
  });

  it("initialize event is stored in the indexed state", () => {
    const initEvent = makeInitializeEvent(
      CONTRACT_A,
      CREATOR_A,
      1_700_000_000_000,
    );
    h.dispatcher.dispatch([initEvent]);

    expect(h.store.getCount()).toBe(1);
    const stored = h.store.queryByContract(CONTRACT_A);
    expect(stored).toHaveLength(1);
    expect(stored[0]!.id).toBe(initEvent.id);
  });

  it("indexed campaign event contains correct creator and goal", () => {
    const initEvent = makeInitializeEvent(
      CONTRACT_A,
      CREATOR_A,
      1_700_000_000_000,
    );
    h.dispatcher.dispatch([initEvent]);

    const stored = h.store.queryByContract(CONTRACT_A)[0]!;
    expect(stored.data["creator"]).toBe(CREATOR_A);
    expect(stored.data["goal"]).toBe(CONTRACT_STATE_A.goal);
    expect(stored.data["deadline"]).toBe(CONTRACT_STATE_A.deadline);
    expect(stored.data["min_contribution"]).toBe(
      CONTRACT_STATE_A.minContribution,
    );
  });

  it("two campaigns have independent init events — no cross-contamination", () => {
    const initA = makeInitializeEvent(CONTRACT_A, CREATOR_A, 1_700_000_000_000);
    const initB = makeInitializeEvent(CONTRACT_B, CREATOR_B, 1_700_000_001_000);
    h.dispatcher.dispatch([initA, initB]);

    expect(h.store.getCount()).toBe(2);

    const storedA = h.store.queryByContract(CONTRACT_A);
    expect(storedA).toHaveLength(1);
    expect(storedA[0]!.data["creator"]).toBe(CREATOR_A);

    const storedB = h.store.queryByContract(CONTRACT_B);
    expect(storedB).toHaveLength(1);
    expect(storedB[0]!.data["creator"]).toBe(CREATOR_B);
  });
});
