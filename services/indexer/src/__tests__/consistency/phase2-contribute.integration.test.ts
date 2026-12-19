/**
 * Consistency suite: Phase 2 — contribution events (#1211).
 *
 * Split from consistency.integration.test.ts (#1930). Shared fixtures and
 * the harness builder live in test/harness/consistency-fixtures.ts.
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  CONTRACT_A,
  CONTRACT_B,
  CONTRACT_STATE_A,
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
// Phase 2 — Contributions
// ---------------------------------------------------------------------------

describe("#1211 — Phase 2: contribution consistency", () => {
  let h: ReturnType<typeof buildTestHarness>;

  beforeEach(() => {
    resetEventSequence();
    h = buildTestHarness();
    // Pre-seed the campaign init event so the store is in a realistic state.
    h.dispatcher.dispatch([
      makeInitializeEvent(CONTRACT_A, CREATOR_A, 1_700_000_000_000),
    ]);
  });

  it("each contribution event is stored exactly once", () => {
    const { contributions } = CONTRACT_STATE_A;
    let runningTotal = BigInt(0);
    let ts = 1_700_000_001_000;

    for (const c of contributions) {
      runningTotal += BigInt(c.amount);
      h.dispatcher.dispatch([
        makeContributeEvent(
          CONTRACT_A,
          c.contributor,
          c.amount,
          runningTotal.toString(),
          ts,
        ),
      ]);
      ts += 1_000;
    }

    // 1 init + 3 contributions
    expect(h.store.getCount()).toBe(4);

    const contribs = h.store.queryByType("donation");
    expect(contribs).toHaveLength(3);
  });

  it("total_raised in the last contribution event matches the contract state", () => {
    const { contributions } = CONTRACT_STATE_A;
    let runningTotal = BigInt(0);
    let ts = 1_700_000_001_000;

    for (const c of contributions) {
      runningTotal += BigInt(c.amount);
      h.dispatcher.dispatch([
        makeContributeEvent(
          CONTRACT_A,
          c.contributor,
          c.amount,
          runningTotal.toString(),
          ts,
        ),
      ]);
      ts += 1_000;
    }

    const contribs = h.store.queryByType("donation");
    // queryByType returns newest-first; the last ingested has the highest total
    const mostRecent = contribs[0]!;
    expect(mostRecent.data["total_raised"]).toBe(CONTRACT_STATE_A.totalRaised);
  });

  it("each contributor address is faithfully stored", () => {
    const { contributions } = CONTRACT_STATE_A;
    let runningTotal = BigInt(0);
    let ts = 1_700_000_001_000;

    for (const c of contributions) {
      runningTotal += BigInt(c.amount);
      h.dispatcher.dispatch([
        makeContributeEvent(
          CONTRACT_A,
          c.contributor,
          c.amount,
          runningTotal.toString(),
          ts,
        ),
      ]);
      ts += 1_000;
    }

    const storedContributors = h.store
      .queryByType("donation")
      .map((e) => e.data["contributor"] as string);

    for (const { contributor } of contributions) {
      expect(storedContributors).toContain(contributor);
    }
  });

  it("contributions from different campaigns are isolated in the indexed state", () => {
    h.dispatcher.dispatch([
      makeInitializeEvent(CONTRACT_B, CREATOR_B, 1_700_000_000_500),
    ]);

    // Contribute to A
    h.dispatcher.dispatch([
      makeContributeEvent(
        CONTRACT_A,
        CONTRIBUTOR_1,
        "1000000000",
        "1000000000",
        1_700_000_002_000,
      ),
    ]);
    // Contribute to B
    h.dispatcher.dispatch([
      makeContributeEvent(
        CONTRACT_B,
        CONTRIBUTOR_2,
        "2000000000",
        "2000000000",
        1_700_000_003_000,
      ),
    ]);

    const contribsA = h.store.queryByContractAndType(CONTRACT_A, "donation");
    expect(contribsA).toHaveLength(1);
    expect(contribsA[0]!.data["contributor"]).toBe(CONTRIBUTOR_1);

    const contribsB = h.store.queryByContractAndType(CONTRACT_B, "donation");
    expect(contribsB).toHaveLength(1);
    expect(contribsB[0]!.data["contributor"]).toBe(CONTRIBUTOR_2);
  });

  it("contribution events are ordered newest-first (consistent with contract order)", () => {
    const { contributions } = CONTRACT_STATE_A;
    let runningTotal = BigInt(0);
    let ts = 1_700_000_001_000;

    const ids: string[] = [];
    for (const c of contributions) {
      runningTotal += BigInt(c.amount);
      const ev = makeContributeEvent(
        CONTRACT_A,
        c.contributor,
        c.amount,
        runningTotal.toString(),
        ts,
      );
      ids.push(ev.id);
      h.dispatcher.dispatch([ev]);
      ts += 1_000;
    }

    const stored = h.store.queryByContractAndType(CONTRACT_A, "donation");
    // Stored newest-first → last ingested ID should be first in the query result
    expect(stored[0]!.id).toBe(ids[ids.length - 1]);
    expect(stored[stored.length - 1]!.id).toBe(ids[0]);
  });
});
