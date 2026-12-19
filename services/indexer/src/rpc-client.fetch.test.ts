/**
 * SorobanRPCClient behaviour over the HTTP transport: event fetching and
 * parsing, the non-retryable and circuit-breaker paths, connection checks and
 * the streaming loop. Global fetch is stubbed; sleeps are injected so retries
 * run instantly.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import pino from "pino";
import { SorobanRPCClient } from "./rpc-client";

const logger = pino({ level: "silent" });
const URL_RPC = "https://rpc.example.invalid";
const noSleep = async (): Promise<void> => {};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function makeClient(
  overrides: Partial<ConstructorParameters<typeof SorobanRPCClient>[0]> = {},
): SorobanRPCClient {
  return new SorobanRPCClient(
    {
      url: URL_RPC,
      contractId: "CPRIMARY",
      circuitBreaker: { failureThreshold: 1, cooldownMs: 60_000 },
      ...overrides,
    },
    logger,
    noSleep,
  );
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach((): void => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach((): void => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("SorobanRPCClient.fetchEvents", () => {
  it("posts a getEvents request scoped to the primary contract", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ result: { events: [] } }));

    await makeClient().fetchEvents(42);

    const [, init] = fetchMock.mock.calls[0];
    const body = JSON.parse((init as { body: string }).body as string);
    expect(body.method).toBe("getEvents");
    expect(body.params.startLedger).toBe(42);
    expect(body.params.filters[0].contractIds).toEqual(["CPRIMARY"]);
  });

  it("subscribes to every configured contract when contractIds is set", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ result: { events: [] } }));

    await makeClient({ contractIds: ["CA", "CB"] }).fetchEvents(1);

    const body = JSON.parse(
      (fetchMock.mock.calls[0][1] as { body: string }).body as string,
    );
    expect(body.params.filters[0].contractIds).toEqual(["CA", "CB"]);
  });

  it("falls back to the primary contract when contractIds is empty", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ result: { events: [] } }));

    await makeClient({ contractIds: [] }).fetchEvents(1);

    const body = JSON.parse(
      (fetchMock.mock.calls[0][1] as { body: string }).body as string,
    );
    expect(body.params.filters[0].contractIds).toEqual(["CPRIMARY"]);
  });

  it("parses events, converting second-based timestamps to milliseconds", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        result: {
          events: [
            {
              id: 7,
              type: "donation",
              contractId: "CPRIMARY",
              timestamp: 1_700_000_000,
              data: { amount: "5" },
            },
          ],
        },
      }),
    );

    const events = await makeClient().fetchEvents(1);

    expect(events).toEqual([
      {
        id: "7",
        type: "donation",
        contractId: "CPRIMARY",
        timestamp: 1_700_000_000_000,
        data: { amount: "5" },
      },
    ]);
  });

  it("falls back to the current time and empty data when fields are absent", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        result: { events: [{ id: "x", type: "t", contractId: "c" }] },
      }),
    );
    const before = Date.now();

    const [event] = await makeClient().fetchEvents(1);

    expect(event.timestamp).toBeGreaterThanOrEqual(before);
    expect(event.timestamp).toBeLessThanOrEqual(Date.now());
    expect(event.data).toEqual({});
  });

  it("returns [] when the response carries no result payload", async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));
    await expect(makeClient().fetchEvents(1)).resolves.toEqual([]);
  });

  it("returns [] for a non-retryable HTTP status without throwing", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "bad" }, 400));
    await expect(makeClient().fetchEvents(1)).resolves.toEqual([]);
  });

  it("surfaces a JSON-RPC error and recovers to [] for the stream loop", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ error: { message: "ledger pruned" } }),
    );

    await expect(makeClient().fetchEvents(1)).resolves.toEqual([]);
  });

  it("returns [] when the transport keeps failing", async () => {
    fetchMock.mockRejectedValue(new Error("socket hang up"));

    await expect(makeClient().fetchEvents(1)).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalled();
  });

  it("short-circuits with [] once the circuit breaker is open", async () => {
    fetchMock.mockRejectedValue(new Error("down"));
    const client = makeClient({
      circuitBreaker: { failureThreshold: 1, cooldownMs: 60_000 },
    });

    await client.fetchEvents(1);
    const callsAfterTrip = fetchMock.mock.calls.length;
    const result = await client.fetchEvents(2);

    expect(result).toEqual([]);
    expect(fetchMock.mock.calls.length).toBe(callsAfterTrip);
    expect(client.getCircuitBreakerMetrics()).toBeDefined();
  });
});

describe("SorobanRPCClient connection state", () => {
  it("reports connected after a successful getLatestLedger", async () => {
    const client = makeClient();
    (
      client as unknown as {
        server: { getLatestLedger: () => Promise<{ sequence: number }> };
      }
    ).server = {
      getLatestLedger: vi.fn().mockResolvedValue({ sequence: 500 }),
    };

    expect(client.isConnected()).toBe(false);
    await expect(client.connect()).resolves.toBe(true);
    expect(client.isConnected()).toBe(true);
  });

  it("reports not connected when getLatestLedger fails", async () => {
    const client = makeClient();
    (
      client as unknown as { server: { getLatestLedger: () => Promise<never> } }
    ).server = {
      getLatestLedger: vi.fn().mockRejectedValue(new Error("unreachable")),
    };

    await expect(client.connect()).resolves.toBe(false);
    expect(client.isConnected()).toBe(false);
  });

  it("exposes circuit breaker metrics", () => {
    const metrics = makeClient().getCircuitBreakerMetrics();
    expect(metrics).toEqual(
      expect.objectContaining({ state: expect.any(String) }),
    );
  });
});

describe("SorobanRPCClient.streamEvents", () => {
  it("yields non-empty batches and advances the ledger cursor", async () => {
    const client = makeClient();
    const batch = [
      { id: "1", timestamp: 1, type: "t", contractId: "c", data: {} },
    ];
    const fetchSpy = vi
      .spyOn(client, "fetchEvents")
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(batch);

    const stream = client.streamEvents();
    const first = await stream.next();

    expect(first.value).toEqual(batch);
    expect(fetchSpy).toHaveBeenNthCalledWith(1, 0);
    // Ledger 0 yielded nothing, so the cursor advances by one to ledger 1.
    expect(fetchSpy).toHaveBeenNthCalledWith(2, 1);
    await stream.return(undefined);
  });

  it("recovers from a stream-level error and keeps polling", async () => {
    const client = makeClient();
    const batch = [
      { id: "9", timestamp: 1, type: "t", contractId: "c", data: {} },
    ];
    vi.spyOn(client, "fetchEvents")
      .mockRejectedValueOnce(new Error("unexpected"))
      .mockResolvedValueOnce(batch);

    const stream = client.streamEvents();
    const first = await stream.next();

    expect(first.value).toEqual(batch);
    await stream.return(undefined);
  });
});
