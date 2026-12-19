/**
 * Consistency suite: Phase 3 — withdraw (#1211).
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
  makeContributeEvent,
  makeInitializeEvent,
  makeWithdrawEvent,
  resetEventSequence,
} from "../../../test/harness/consistency-fixtures.js";

// ---------------------------------------------------------------------------
// Phase 3 — Withdraw
// ---------------------------------------------------------------------------

describe("#1211 — Phase 3: withdraw consistency", () => {
  let h: ReturnType<typeof buildTestHarness>;
  /** Timestamp of the last contribution — used to assert relative ordering. */
  let lastContribTs: number;

  beforeEach(() => {
    resetEventSequence();
    h = buildTestHarness();

    // Initialize
    h.dispatcher.dispatch([
      makeInitializeEvent(CONTRACT_A, CREATOR_A, 1_700_000_000_000),
    ]);

    // All contributions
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
    lastContribTs = ts - 1_000;
  });

  it("withdraw event is stored in the indexed state", () => {
    const withdrawTs = lastContribTs + 5_000;
    h.dispatcher.dispatch([
      makeWithdrawEvent(CONTRACT_A, CREATOR_A, withdrawTs),
    ]);

    const events = h.store.queryByContract(CONTRACT_A);
    // init + 3 contribs + withdraw = 5 events
    expect(events).toHaveLength(5);
    // Newest-first → withdraw should be the most recent event for this contract
    expect(events[0]!.data["action"]).toBe("withdraw");
  });

  it("withdraw event carries correct creator and amount", () => {
    const withdrawTs = lastContribTs + 5_000;
    h.dispatcher.dispatch([
      makeWithdrawEvent(CONTRACT_A, CREATOR_A, withdrawTs),
    ]);

    const withdrawEvents = h.store
      .queryByContract(CONTRACT_A)
      .filter((e) => e.data["action"] === "withdraw");

    expect(withdrawEvents).toHaveLength(1);
    expect(withdrawEvents[0]!.data["creator"]).toBe(CREATOR_A);
    expect(withdrawEvents[0]!.data["amount_withdrawn"]).toBe(
      CONTRACT_STATE_A.totalRaised,
    );
  });

  it("withdraw event timestamp is strictly after all contribution timestamps", () => {
    const withdrawTs = lastContribTs + 5_000;
    h.dispatcher.dispatch([
      makeWithdrawEvent(CONTRACT_A, CREATOR_A, withdrawTs),
    ]);

    const events = h.store.queryByContract(CONTRACT_A);
    const withdrawEvent = events.find((e) => e.data["action"] === "withdraw")!;
    const contribEvents = events.filter((e) => e.type === "donation");

    for (const c of contribEvents) {
      expect(withdrawEvent.timestamp).toBeGreaterThan(c.timestamp);
    }
  });

  it("withdraw event on campaign B does not appear in campaign A queries", () => {
    h.dispatcher.dispatch([
      makeInitializeEvent(CONTRACT_B, CREATOR_B, 1_700_000_000_500),
    ]);
    const withdrawTs = lastContribTs + 5_000;
    h.dispatcher.dispatch([
      makeWithdrawEvent(CONTRACT_B, CREATOR_B, withdrawTs),
    ]);

    const eventsA = h.store.queryByContract(CONTRACT_A);
    const withdrawInA = eventsA.filter((e) => e.data["action"] === "withdraw");
    expect(withdrawInA).toHaveLength(0);
  });
});
