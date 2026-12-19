/**
 * Secondary-index behaviour of EventStore (#894): enable/disable lifecycle,
 * indexed vs. linear-scan query parity, eviction and verification.
 */
import { describe, it, expect } from "vitest";
import pino from "pino";
import { EventStore, type IndexerEvent } from "./event-store";

const logger = pino({ level: "silent" });

function ev(
  id: string,
  contractId: string,
  type: string,
  timestamp: number,
): IndexerEvent {
  return { id, contractId, type, timestamp, data: { id } };
}

const SAMPLE: IndexerEvent[] = [
  ev("a", "C1", "donation", 1000),
  ev("b", "C1", "campaign", 2000),
  ev("c", "C2", "donation", 3000),
  ev("d", "C2", "donation", 4000),
  ev("e", "C3", "achievement", 5000),
];

function idsOf(events: IndexerEvent[]): string[] {
  return events.map((e) => e.id);
}

describe("EventStore secondary indexes", () => {
  describe("lifecycle", () => {
    it("starts with indexes disabled", () => {
      const store = new EventStore(logger);
      expect(store.areIndexesEnabled).toBe(false);
    });

    it("builds indexes from events already stored when enabled", () => {
      const store = new EventStore(logger);
      store.addEvents(SAMPLE);

      store.enableIndexes();

      expect(store.areIndexesEnabled).toBe(true);
      expect(store.verifyIndexes()).toBe(true);
      expect(idsOf(store.queryByContract("C2"))).toEqual(["d", "c"]);
    });

    it("enableIndexes is idempotent", () => {
      const store = new EventStore(logger);
      store.addEvents(SAMPLE);
      store.enableIndexes();
      store.enableIndexes();

      expect(store.verifyIndexes()).toBe(true);
      expect(store.getCount()).toBe(SAMPLE.length);
    });

    it("disableIndexes frees the indexes and falls back to scans", () => {
      const store = new EventStore(logger);
      store.addEvents(SAMPLE);
      store.enableIndexes();

      store.disableIndexes();

      expect(store.areIndexesEnabled).toBe(false);
      expect(store.verifyIndexes()).toBe(false);
      expect(idsOf(store.queryByType("donation"))).toEqual(["d", "c", "a"]);
    });

    it("disableIndexes is idempotent", () => {
      const store = new EventStore(logger);
      store.disableIndexes();
      store.disableIndexes();
      expect(store.areIndexesEnabled).toBe(false);
    });
  });

  describe("indexed queries match linear-scan results", () => {
    const scanStore = (): EventStore => {
      const s = new EventStore(logger);
      s.addEvents(SAMPLE);
      return s;
    };
    const indexedStore = (): EventStore => {
      const s = new EventStore(logger);
      s.enableIndexes();
      s.addEvents(SAMPLE);
      return s;
    };

    it("queryByContract", () => {
      expect(idsOf(indexedStore().queryByContract("C1"))).toEqual(
        idsOf(scanStore().queryByContract("C1")),
      );
    });

    it("queryByType", () => {
      expect(idsOf(indexedStore().queryByType("donation"))).toEqual(
        idsOf(scanStore().queryByType("donation")),
      );
    });

    it("queryByContractAndType", () => {
      expect(
        idsOf(indexedStore().queryByContractAndType("C2", "donation")),
      ).toEqual(idsOf(scanStore().queryByContractAndType("C2", "donation")));
    });

    it("queryByContractAndType intersects when the type bucket is the smaller side", () => {
      // C1 has 2 events, "achievement" has 1: exercises the smaller/larger swap.
      const s = indexedStore();
      expect(idsOf(s.queryByContractAndType("C1", "achievement"))).toEqual([]);
      expect(idsOf(s.queryByContractAndType("C3", "achievement"))).toEqual([
        "e",
      ]);
    });

    it("queryByContractAndType returns [] for an unknown contract or type", () => {
      const s = indexedStore();
      expect(s.queryByContractAndType("NOPE", "donation")).toEqual([]);
      expect(s.queryByContractAndType("C1", "nope")).toEqual([]);
    });

    it("respects the limit after sorting newest first", () => {
      const s = indexedStore();
      expect(idsOf(s.queryByType("donation", 2))).toEqual(["d", "c"]);
      expect(idsOf(s.queryByContractAndType("C2", "donation", 1))).toEqual([
        "d",
      ]);
    });

    it("returns [] for missing keys in the indexed path", () => {
      const s = indexedStore();
      expect(s.queryByContract("missing")).toEqual([]);
      expect(s.queryByType("missing")).toEqual([]);
    });
  });

  describe("eviction", () => {
    it("keeps indexes consistent when old events are evicted", () => {
      const s = new EventStore(logger, 2);
      s.enableIndexes();
      s.addEvents(SAMPLE);

      expect(s.getCount()).toBe(2);
      expect(s.verifyIndexes()).toBe(true);
      expect(idsOf(s.queryByContract("C1"))).toEqual([]);
    });

    it("maxCapacity takes precedence over maxSize", () => {
      const s = new EventStore(logger, 10000, 3);
      expect(s.getCapacity()).toBe(3);
      expect(s.getConfig()).toEqual({ maxCapacity: 3 });
      s.addEvents(SAMPLE);
      expect(s.getCount()).toBe(3);
    });

    it("reports the default capacity when none is configured", () => {
      const s = new EventStore(logger);
      expect(s.getCapacity()).toBe(10000);
      expect(s.getConfig()).toEqual({ maxCapacity: undefined });
    });
  });

  describe("verifyIndexes", () => {
    it("detects an event missing from its contract bucket", () => {
      const s = new EventStore(logger);
      s.enableIndexes();
      s.addEvents(SAMPLE);
      (
        s as unknown as { contractIndex: Map<string, Set<string>> }
      ).contractIndex
        .get("C1")!
        .delete("a");

      expect(s.verifyIndexes()).toBe(false);
    });

    it("detects an event missing from its type bucket", () => {
      const s = new EventStore(logger);
      s.enableIndexes();
      s.addEvents(SAMPLE);
      (s as unknown as { typeIndex: Map<string, Set<string>> }).typeIndex
        .get("achievement")!
        .delete("e");

      expect(s.verifyIndexes()).toBe(false);
    });

    it("detects a dangling index entry that points at no stored event", () => {
      const s = new EventStore(logger);
      s.enableIndexes();
      s.addEvents(SAMPLE);
      (
        s as unknown as { contractIndex: Map<string, Set<string>> }
      ).contractIndex
        .get("C1")!
        .add("ghost");

      expect(s.verifyIndexes()).toBe(false);
    });

    it("detects a dangling entry in the type index", () => {
      const s = new EventStore(logger);
      s.enableIndexes();
      s.addEvents(SAMPLE);
      (s as unknown as { typeIndex: Map<string, Set<string>> }).typeIndex
        .get("donation")!
        .add("ghost");

      expect(s.verifyIndexes()).toBe(false);
    });
  });

  describe("clear", () => {
    it("empties events and both indexes", () => {
      const s = new EventStore(logger);
      s.enableIndexes();
      s.addEvents(SAMPLE);

      s.clear();

      expect(s.getCount()).toBe(0);
      expect(s.queryByContract("C1")).toEqual([]);
      expect(s.verifyIndexes()).toBe(true);
    });
  });
});
