/**
 * Shared fixtures and harness for the event-ingestion suites (#938), split out
 * by scenario (#1930). The clock is fixed: fixtures never read Date.now().
 */
/**
 * Integration tests for the indexer event ingestion pipeline. (#938)
 *
 * These tests build a lightweight test harness that streams a scripted
 * sequence of simulated Horizon events through the same ingestion path that
 * production uses (EventStore.addEvents → query helpers), so they exercise
 * the full round-trip without any network I/O.
 *
 * Coverage:
 *  - campaign, donation, and achievement event types
 *  - EventStore state after ingestion matches the expected dataset exactly
 *  - Malformed / invalid payloads are rejected gracefully (no crash, no
 *    state corruption)
 *  - Out-of-order event arrival produces correct final state
 *
 * To run:
 *   npm test --workspace=services/indexer
 *   # or from the repo root:
 *   npx vitest --project services/indexer
 */

import { describe, it, expect, beforeEach } from "vitest";
import pino from "pino";
import { EventStore, type IndexerEvent } from "../../src/event-store";

// ── Fixtures ─────────────────────────────────────────────────────────────────

export const CONTRACT_A =
  "CCAMPAIGN111111111111111111111111111111111111111111111";
export const CONTRACT_B =
  "CCAMPAIGN222222222222222222222222222222222222222222222";
export const CONTRIBUTOR_1 =
  "GCONTRIB1111111111111111111111111111111111111111111111";
export const CONTRIBUTOR_2 =
  "GCONTRIB2222222222222222222222222222222222222222222222";

/** Minimal horizon event payloads that mirror the realistic fixture file */
export const horizonFixtures = {
  campaign: [
    {
      id: "campaign-001",
      timestamp: 1_700_000_001,
      type: "campaign",
      contractId: CONTRACT_A,
      data: {
        creator: "GCREATOR111111111111111111111111111111111111111111111",
        title: "Clean Water Initiative",
        goal: "10000000000",
        deadline: "1800000000",
        token: "CTOKEN11111111111111111111111111111111111111111111111",
        min_contribution: "1000000",
      },
    },
    {
      id: "campaign-002",
      timestamp: 1_700_000_050,
      type: "campaign",
      contractId: CONTRACT_B,
      data: {
        creator: "GCREATOR222222222222222222222222222222222222222222222",
        title: "Solar Panel Grid",
        goal: "50000000000",
        deadline: "1900000000",
        token: "CTOKEN22222222222222222222222222222222222222222222222",
        min_contribution: "5000000",
      },
    },
  ] satisfies IndexerEvent[],

  donation: [
    {
      id: "donation-001",
      timestamp: 1_700_000_100,
      type: "donation",
      contractId: CONTRACT_A,
      data: {
        contributor: CONTRIBUTOR_1,
        amount: "500000000",
        total_raised: "500000000",
      },
    },
    {
      id: "donation-002",
      timestamp: 1_700_000_200,
      type: "donation",
      contractId: CONTRACT_A,
      data: {
        contributor: CONTRIBUTOR_2,
        amount: "1000000000",
        total_raised: "1500000000",
      },
    },
    {
      id: "donation-003",
      timestamp: 1_700_000_300,
      type: "donation",
      contractId: CONTRACT_B,
      data: {
        contributor: CONTRIBUTOR_1,
        amount: "2000000000",
        total_raised: "2000000000",
      },
    },
  ] satisfies IndexerEvent[],

  achievement: [
    {
      id: "achievement-001",
      timestamp: 1_700_000_400,
      type: "achievement",
      contractId: CONTRACT_A,
      data: {
        contributor: CONTRIBUTOR_1,
        achievement_type: "first_contribution",
        badge: "pioneer",
        points: 100,
      },
    },
    {
      id: "achievement-002",
      timestamp: 1_700_000_500,
      type: "achievement",
      contractId: CONTRACT_B,
      data: {
        contributor: CONTRIBUTOR_1,
        achievement_type: "top_contributor",
        badge: "champion",
        points: 500,
      },
    },
  ] satisfies IndexerEvent[],
};

// ── Harness ───────────────────────────────────────────────────────────────────

/**
 * Simulates the ingestion pipeline in index.ts:
 *   for await (const events of rpcClient.streamEvents()) { eventStore.addEvents(events) }
 *
 * Accepts an array of batches (each batch = one "ledger tick") and feeds them
 * one by one into the provided EventStore so tests can assert mid-stream state
 * as well as final state.
 */
export async function* simulateHorizonStream(
  batches: IndexerEvent[][],
): AsyncGenerator<IndexerEvent[]> {
  for (const batch of batches) {
    yield batch;
  }
}

export async function ingestBatches(
  store: EventStore,
  batches: IndexerEvent[][],
): Promise<void> {
  for await (const events of simulateHorizonStream(batches)) {
    store.addEvents(events);
  }
}

/** Fixed clock for malformed-event fixtures: no wall-clock reads (#1930). */
export const FIXED_TIMESTAMP_MS = 1_700_000_000_000;
