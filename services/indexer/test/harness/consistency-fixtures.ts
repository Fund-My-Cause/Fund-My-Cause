/**
 * Shared fixtures, event factories and harness builder for the contract-vs-indexer
 * consistency suites (#1211, split out for #1930).
 *
 * Event timestamps are fixed inputs supplied by each test, so nothing here reads
 * the wall clock and the suites stay deterministic.
 */
import pino from "pino";
import { EventStore } from "../../src/event-store.js";
import { EventStoreRepository } from "../../src/repository-impl.js";
import {
  CampaignHandler,
  DonationHandler,
  AchievementHandler,
  EventDispatcher,
} from "../../src/handlers/index.js";
import type { IndexerEvent } from "../../src/rpc-client.js";

// ---------------------------------------------------------------------------
// Test constants — deterministic Stellar-style addresses
// ---------------------------------------------------------------------------

/** Crowdfund contract for campaign A (fully funded lifecycle). */
export const CONTRACT_A =
  "CCONSISTENCY1111111111111111111111111111111111111111111";
/** Crowdfund contract for campaign B (partial/unfunded lifecycle, for isolation). */
export const CONTRACT_B =
  "CCONSISTENCY2222222222222222222222222222222222222222222";

export const CREATOR_A =
  "GCREATOR_A_11111111111111111111111111111111111111111111111";
export const CREATOR_B =
  "GCREATOR_B_22222222222222222222222222222222222222222222222";

export const CONTRIBUTOR_1 =
  "GCONTRIBUTOR_1_111111111111111111111111111111111111111111";
export const CONTRIBUTOR_2 =
  "GCONTRIBUTOR_2_222222222222222222222222222222222222222222";
export const CONTRIBUTOR_3 =
  "GCONTRIBUTOR_3_333333333333333333333333333333333333333333";

export const TOKEN =
  "CTOKEN_NATIVE_OR_ASSET_111111111111111111111111111111111111";

// ---------------------------------------------------------------------------
// Contract-state fixture — mirrors what the Soroban contract would emit
// ---------------------------------------------------------------------------

/**
 * Simulated contract state for campaign A.
 * The test harness uses these values to verify the indexed state matches.
 */
export const CONTRACT_STATE_A = {
  goal: "10000000000", // 1 000 XLM (in stroops)
  deadline: "1900000000", // Unix seconds — far future
  minContribution: "100000000", // 10 XLM
  contributions: [
    { contributor: CONTRIBUTOR_1, amount: "3000000000" }, // 300 XLM
    { contributor: CONTRIBUTOR_2, amount: "4000000000" }, // 400 XLM
    { contributor: CONTRIBUTOR_3, amount: "3000000000" }, // 300 XLM — goal exactly met
  ],
  /** Expected total after all contributions. */
  get totalRaised(): string {
    return this.contributions
      .reduce((acc, c) => acc + BigInt(c.amount), BigInt(0))
      .toString();
  },
};

// ---------------------------------------------------------------------------
// Event factory helpers — produce IndexerEvent objects that mirror what the
// Soroban contract RPC response would contain (post-parseEvent normalisation).
// Timestamps are expressed as UTC milliseconds (as the indexer stores them).
// ---------------------------------------------------------------------------

let _seq = 0;

/** Resets the event-id sequence so each test starts from a known state. */
export function resetEventSequence(): void {
  _seq = 0;
}
export function nextId(prefix: string): string {
  return `${prefix}-${++_seq}`;
}

export function makeInitializeEvent(
  contractId: string,
  creator: string,
  ts: number,
): IndexerEvent {
  return {
    id: nextId("init"),
    timestamp: ts,
    type: "campaign",
    contractId,
    data: {
      creator,
      title:
        contractId === CONTRACT_A
          ? "Clean Water Initiative"
          : "Solar Grid Project",
      goal: CONTRACT_STATE_A.goal,
      deadline: CONTRACT_STATE_A.deadline,
      token: TOKEN,
      min_contribution: CONTRACT_STATE_A.minContribution,
    },
  };
}

export function makeContributeEvent(
  contractId: string,
  contributor: string,
  amount: string,
  totalRaisedSoFar: string,
  ts: number,
): IndexerEvent {
  return {
    id: nextId("contrib"),
    timestamp: ts,
    // The DonationHandler canonical type; production uses "Contribute" alias too —
    // we test the canonical path here; alias path is covered in dispatcher tests.
    type: "donation",
    contractId,
    data: { contributor, amount, total_raised: totalRaisedSoFar },
  };
}

export function makeWithdrawEvent(
  contractId: string,
  creator: string,
  ts: number,
): IndexerEvent {
  return {
    id: nextId("withdraw"),
    timestamp: ts,
    type: "campaign",
    contractId,
    data: {
      action: "withdraw",
      creator,
      amount_withdrawn: CONTRACT_STATE_A.totalRaised,
    },
  };
}

export function makeCloseEvent(contractId: string, ts: number): IndexerEvent {
  return {
    id: nextId("close"),
    timestamp: ts,
    type: "campaign",
    contractId,
    data: { action: "close", final_status: "ARCHIVED" },
  };
}

// ---------------------------------------------------------------------------
// Harness setup
// ---------------------------------------------------------------------------

export const silentLogger = pino({ level: "silent" });

export function buildTestHarness() {
  const store = new EventStore(silentLogger);
  const repo = new EventStoreRepository(store, silentLogger);
  const dispatcher = new EventDispatcher(
    [
      new CampaignHandler(silentLogger),
      new DonationHandler(silentLogger),
      new AchievementHandler(silentLogger),
    ],
    repo,
    silentLogger,
  );
  return { store, repo, dispatcher };
}
