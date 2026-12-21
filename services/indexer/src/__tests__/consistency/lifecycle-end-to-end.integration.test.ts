/**
 * Consistency suite: Full lifecycle end-to-end consistency (#1211).
 *
 * Split from consistency.integration.test.ts (#1930). Shared fixtures and
 * the harness builder live in test/harness/consistency-fixtures.ts.
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  CONTRACT_A,
  CONTRACT_STATE_A,
  CONTRIBUTOR_1,
  CREATOR_A,
  buildTestHarness,
  makeCloseEvent,
  makeContributeEvent,
  makeInitializeEvent,
  makeWithdrawEvent,
  resetEventSequence,
} from "../../../test/harness/consistency-fixtures.js";

// ---------------------------------------------------------------------------
// Full lifecycle — end-to-end consistency
// ---------------------------------------------------------------------------

describe("#1211 — Full lifecycle end-to-end consistency", () => {
  let h: ReturnType<typeof buildTestHarness>;

  beforeEach(() => {
    resetEventSequence();
    h = buildTestHarness();
  });

  it("ingesting all four phases in order produces the correct total event count", () => {
    let ts = 1_700_000_000_000;

    // Phase 1 — initialize
    h.dispatcher.dispatch([makeInitializeEvent(CONTRACT_A, CREATOR_A, ts)]);

    // Phase 2 — all contributions
    let runningTotal = BigInt(0);
    for (const c of CONTRACT_STATE_A.contributions) {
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

    // Phase 3 — withdraw
    ts += 5_000;
    h.dispatcher.dispatch([makeWithdrawEvent(CONTRACT_A, CREATOR_A, ts)]);

    // Phase 4 — close
    ts += 10_000;
    h.dispatcher.dispatch([makeCloseEvent(CONTRACT_A, ts)]);

    const allEvents = h.store.queryByContract(CONTRACT_A);
    const expectedCount = 1 + CONTRACT_STATE_A.contributions.length + 1 + 1;
    expect(allEvents).toHaveLength(expectedCount);
  });

  it("the indexed total_raised matches the sum of all contributions (contract invariant)", () => {
    let ts = 1_700_000_000_000;

    h.dispatcher.dispatch([makeInitializeEvent(CONTRACT_A, CREATOR_A, ts)]);

    let runningTotal = BigInt(0);
    for (const c of CONTRACT_STATE_A.contributions) {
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

    // The most recent contribution event's total_raised must equal the
    // expected contract-side total.
    const contribs = h.store.queryByType("donation");
    const latestTotal = contribs[0]!.data["total_raised"] as string;
    expect(latestTotal).toBe(CONTRACT_STATE_A.totalRaised);
  });

  it("all lifecycle event IDs are unique (no accidental duplicates)", () => {
    let ts = 1_700_000_000_000;

    h.dispatcher.dispatch([makeInitializeEvent(CONTRACT_A, CREATOR_A, ts)]);

    let runningTotal = BigInt(0);
    for (const c of CONTRACT_STATE_A.contributions) {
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

    ts += 5_000;
    h.dispatcher.dispatch([makeWithdrawEvent(CONTRACT_A, CREATOR_A, ts)]);
    ts += 10_000;
    h.dispatcher.dispatch([makeCloseEvent(CONTRACT_A, ts)]);

    const allEvents = h.store.queryByContract(CONTRACT_A);
    const ids = allEvents.map((e) => e.id);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(ids.length);
  });

  it("re-ingesting the entire lifecycle is idempotent (no duplicates in indexed state)", () => {
    let ts = 1_700_000_000_000;

    // Keep references to all events so we can re-ingest them.
    const allEvents: IndexerEvent[] = [];

    const initEvent = makeInitializeEvent(CONTRACT_A, CREATOR_A, ts);
    allEvents.push(initEvent);
    h.dispatcher.dispatch([initEvent]);

    let runningTotal = BigInt(0);
    for (const c of CONTRACT_STATE_A.contributions) {
      ts += 1_000;
      runningTotal += BigInt(c.amount);
      const ev = makeContributeEvent(
        CONTRACT_A,
        c.contributor,
        c.amount,
        runningTotal.toString(),
        ts,
      );
      allEvents.push(ev);
      h.dispatcher.dispatch([ev]);
    }

    ts += 5_000;
    const withdrawEvent = makeWithdrawEvent(CONTRACT_A, CREATOR_A, ts);
    allEvents.push(withdrawEvent);
    h.dispatcher.dispatch([withdrawEvent]);

    ts += 10_000;
    const closeEvent = makeCloseEvent(CONTRACT_A, ts);
    allEvents.push(closeEvent);
    h.dispatcher.dispatch([closeEvent]);

    // Re-ingest all events a second time — EventStore uses Map.set which is
    // idempotent for the same ID.
    h.dispatcher.dispatch(allEvents);

    const expectedCount = 1 + CONTRACT_STATE_A.contributions.length + 1 + 1;
    expect(h.store.queryByContract(CONTRACT_A)).toHaveLength(expectedCount);
  });

  it("'Contribute' alias events are routed correctly by the dispatcher", () => {
    /**
     * The Soroban contract originally emitted 'Contribute' (capital C) events.
     * DonationHandler.aliases = ['Contribute'] maps them to the donation handler.
     * This test verifies the alias path end-to-end.
     */
    let ts = 1_700_000_000_000;

    h.dispatcher.dispatch([makeInitializeEvent(CONTRACT_A, CREATOR_A, ts)]);

    const contributeAliasEvent: IndexerEvent = {
      id: "contrib-alias-001",
      timestamp: ts + 1_000,
      type: "Contribute", // legacy type name — must route to DonationHandler
      contractId: CONTRACT_A,
      data: {
        contributor: CONTRIBUTOR_1,
        amount: "5000000000",
        total_raised: "5000000000",
      },
    };

    // Must not throw
    expect(() => h.dispatcher.dispatch([contributeAliasEvent])).not.toThrow();

    // Event must be stored (DonationHandler stores it via repository.addEvents)
    expect(h.store.getCount()).toBe(2); // init + alias contribute
    const stored = h.store.queryByContract(CONTRACT_A);
    expect(stored.map((e) => e.id)).toContain("contrib-alias-001");
  });
});
