/**
 * Shared fixtures and helpers for reorg simulation suites.
 * Split out of reorg.integration.test.ts (#1930). Nothing here reads the wall clock.
 */
/**
 * Integration tests for chain reorg handling — Issue #1169
 *
 * A "reorg" (chain reorganisation) occurs when the canonical chain switches
 * to a different fork, invalidating one or more previously-confirmed ledgers.
 * The indexer must:
 *   1. Roll back (remove) events that belonged to the orphaned ledger(s).
 *   2. Replay (re-ingest) the replacement events from the new canonical fork.
 *   3. Leave events from ledgers that were NOT reorganised completely intact.
 *
 * ── Simulation approach ───────────────────────────────────────────────────
 * We cannot connect to a live Stellar node in unit/integration tests, so we
 * simulate reorgs by encoding "ledger sequences" in event IDs and timestamps
 * and feeding the EventStore three distinct phases:
 *
 *   Phase 1 – Normal ingestion of events from ledger N onwards.
 *   Phase 2 – Reorg detected: events from the orphaned fork are removed via
 *              a `rollback(fromLedger)` helper that deletes all events whose
 *              ID carries the orphaned ledger sequence.
 *   Phase 3 – Replay: canonical replacement events for the same ledger range
 *              are re-ingested.
 *
 * The ReorgSimulator class below encapsulates this state machine and is
 * deliberately kept thin — it calls only the public EventStore API
 * (addEvents / queryByContract / queryByType / clear / getCount) so these
 * tests remain valid even if the internal EventStore storage mechanism changes.
 *
 * ── Why not add a reorg() method to EventStore? ───────────────────────────
 * In the current architecture the indexer's RPC client detects ledger
 * reversions and the store simply holds whatever events the RPC client
 * provides.  The reorg "logic" lives in the streaming layer.  The harness
 * below mirrors that responsibility split:  EventStore knows nothing about
 * reorgs; the harness drives the rollback → replay sequence from the outside.
 *
 * To run:
 *   npm test --workspace=services/indexer
 *   # from the repo root:
 *   npx vitest --project services/indexer
 */

import { describe, it, expect, beforeEach } from "vitest";
import pino from "pino";
import { EventStore, type IndexerEvent } from "../../src/event-store";

// ── Constants ────────────────────────────────────────────────────────────────

export const CONTRACT_A =
  "CCAMPAIGN111111111111111111111111111111111111111111111";
export const CONTRACT_B =
  "CCAMPAIGN222222222222222222222222222222222222222222222";

export const silentLogger = pino({ level: "silent" });

// ── Reorg Simulation Harness ─────────────────────────────────────────────────

/**
 * Encodes a ledger sequence into an event ID so the harness can identify
 * which ledger produced a given event.
 *
 * Format: `<ledger>-<type>-<index>` — e.g. "42-donation-0"
 */
export function mkEventId(
  ledger: number,
  contractId: string,
  type: string,
  index: number,
): string {
  // The contract id is part of the key: events from different contracts in the
  // same ledger must not collide, or the store silently de-duplicates them.
  return `${ledger}-${contractId}-${type}-${index}`;
}

/**
 * Extract the ledger number from an event ID produced by mkEventId().
 */
export function ledgerFromId(id: string): number {
  return parseInt(id.split("-")[0]!, 10);
}

/**
 * Build a batch of events for a specific ledger.
 */
export function makeLedgerEvents(
  ledger: number,
  contractId: string,
  type: string,
  count: number,
  baseTimestamp: number,
): IndexerEvent[] {
  return Array.from({ length: count }, (_, i) => ({
    id: mkEventId(ledger, contractId, type, i),
    timestamp: baseTimestamp + ledger * 1000 + i,
    type,
    contractId,
    data: { ledger, index: i },
  }));
}

/**
 * Reorg simulation harness.
 *
 * Wraps an EventStore and provides:
 *  - ingest(batches)   — stream events in (mirrors production ingestion loop)
 *  - rollback(ledger)  — remove all events from `ledger` and above
 *  - replay(batches)   — re-ingest replacement events after rollback
 *  - snapshot()        — returns a sorted copy of all stored event IDs
 */
export class ReorgSimulator {
  constructor(public readonly store: EventStore) {}

  /** Ingest a sequence of ledger batches. */
  ingest(batches: IndexerEvent[][]): void {
    for (const batch of batches) {
      this.store.addEvents(batch);
    }
  }

  /**
   * Roll back all events from `fromLedger` and above.
   *
   * This mirrors what the production streaming layer does when the RPC
   * client detects that the tip of the canonical chain has rewound:
   * it calls the repository to purge orphaned events, then re-fetches the
   * replacement ledger range.
   *
   * Implementation note: EventStore has no native "delete by ledger" API
   * (it uses Map<id, event> keyed on stable event IDs).  The harness performs
   * the rollback by:
   *   1. Scanning all stored events.
   *   2. Collecting the IDs whose ledger number ≥ fromLedger.
   *   3. Rebuilding the store with only the surviving events.
   *
   * A real persistence layer (e.g. PostgreSQL) would use a DELETE WHERE
   * ledger_sequence >= fromLedger statement instead.
   */
  rollback(fromLedger: number): string[] {
    const allEvents = this.store.getAllEvents(100_000);
    const surviving = allEvents.filter((e) => ledgerFromId(e.id) < fromLedger);
    const removed = allEvents
      .filter((e) => ledgerFromId(e.id) >= fromLedger)
      .map((e) => e.id);

    // Rebuild the store with only the surviving events.
    this.store.clear();
    if (surviving.length > 0) {
      this.store.addEvents(surviving);
    }

    return removed;
  }

  /** Re-ingest replacement (canonical) events after a rollback. */
  replay(batches: IndexerEvent[][]): void {
    this.ingest(batches);
  }

  /** Sorted snapshot of all event IDs currently in the store. */
  snapshot(): string[] {
    return this.store
      .getAllEvents(100_000)
      .map((e) => e.id)
      .sort();
  }
}
