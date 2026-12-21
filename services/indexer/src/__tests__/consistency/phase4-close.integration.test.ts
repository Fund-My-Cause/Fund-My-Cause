/**
 * Consistency suite: Phase 4 — close / archive (#1211).
 *
 * Split from consistency.integration.test.ts (#1930). Shared fixtures and
 * the harness builder live in test/harness/consistency-fixtures.ts.
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  CONTRACT_A,
  CONTRACT_STATE_A,
  CREATOR_A,
  buildTestHarness,
  makeCloseEvent,
  makeContributeEvent,
  makeInitializeEvent,
  makeWithdrawEvent,
  resetEventSequence,
} from "../../../test/harness/consistency-fixtures.js";

// ---------------------------------------------------------------------------
// Phase 4 — Close / archive
// ---------------------------------------------------------------------------

describe("#1211 — Phase 4: close/archive consistency", () => {
  let h: ReturnType<typeof buildTestHarness>;
  let withdrawTs: number;

  beforeEach(() => {
    resetEventSequence();
    h = buildTestHarness();

    let ts = 1_700_000_000_000;

    // Initialize
    h.dispatcher.dispatch([makeInitializeEvent(CONTRACT_A, CREATOR_A, ts)]);

    // Contributions
    const { contributions } = CONTRACT_STATE_A;
    let runningTotal = BigInt(0);
    for (const c of contributions) {
      ts += 1_000;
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
    }

    // Withdraw
    ts += 5_000;
    withdrawTs = ts;
    h.dispatcher.dispatch([makeWithdrawEvent(CONTRACT_A, CREATOR_A, ts)]);
  });

  it("close event is stored in the indexed state", () => {
    const closeTs = withdrawTs + 10_000;
    h.dispatcher.dispatch([makeCloseEvent(CONTRACT_A, closeTs)]);

    // init + 3 contribs + withdraw + close = 6
    expect(h.store.queryByContract(CONTRACT_A)).toHaveLength(6);
  });

  it("close event is the most recent event for the campaign (newest-first order)", () => {
    const closeTs = withdrawTs + 10_000;
    h.dispatcher.dispatch([makeCloseEvent(CONTRACT_A, closeTs)]);

    const events = h.store.queryByContract(CONTRACT_A);
    // queryByContract sorts newest-first → close event must be first
    expect(events[0]!.data["action"]).toBe("close");
    expect(events[0]!.data["final_status"]).toBe("ARCHIVED");
  });

  it("close event timestamp is strictly after withdraw event timestamp", () => {
    const closeTs = withdrawTs + 10_000;
    h.dispatcher.dispatch([makeCloseEvent(CONTRACT_A, closeTs)]);

    const events = h.store.queryByContract(CONTRACT_A);
    const closeEvent = events.find((e) => e.data["action"] === "close")!;
    const withdrawEvent = events.find((e) => e.data["action"] === "withdraw")!;

    expect(closeEvent.timestamp).toBeGreaterThan(withdrawEvent.timestamp);
  });

  it("all four lifecycle phases produce exactly the expected event count", () => {
    const closeTs = withdrawTs + 10_000;
    h.dispatcher.dispatch([makeCloseEvent(CONTRACT_A, closeTs)]);

    const all = h.store.queryByContract(CONTRACT_A);
    // 1 init + 3 contributions + 1 withdraw + 1 close
    expect(all).toHaveLength(1 + CONTRACT_STATE_A.contributions.length + 1 + 1);
  });
});
