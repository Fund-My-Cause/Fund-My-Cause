/**
 * SDK Soroban Integration Tests (#1178, #1932)
 *
 * Exercises the real FmcClient code paths — including the Stellar SDK's own
 * JSON-RPC and Horizon HTTP clients — against an MSW node server. No module
 * mocks of the Stellar SDK are used; every response is genuine RPC/Horizon JSON
 * with XDR-encoded return values, so argument encoding, simulation parsing,
 * scValToNative decoding, error mapping and the write lifecycle all run for real.
 *
 * Any request to a host without a handler fails the test (onUnhandledRequest:
 * "error"), so the suite cannot reach a live network.
 *
 * Covers:
 * - Argument encoding (Address, nativeToScVal, xlmToStroops)
 * - Simulation result decoding (scValToNative)
 * - Contract error mapping (parseAndThrow → FmcContractError) on view and write paths
 * - Transaction polling retries (NOT_FOUND → SUCCESS, FAILED, exhaustion)
 * - Transport failures and Horizon lookup failures surfacing as errors
 * - Write method lifecycle (prepare → sign → submit → poll)
 * - Utility functions (xlmToStroops, stroopsToXlm, bpsToPercent, etc.)
 */

import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { FmcClient } from "./client";
import { parseAndThrow, FmcContractError } from "./errors";
import {
  xlmToStroops,
  stroopsToXlm,
  bpsToPercent,
  unixToDate,
  daysUntil,
  STROOPS_PER_XLM,
} from "./utils";
import {
  nativeToScVal,
  xdr,
  Address,
  TransactionBuilder,
  type Transaction,
} from "@stellar/stellar-sdk";

// ── Fixtures ─────────────────────────────────────────────────────────────────

const PASSPHRASE = "Test SDF Network ; September 2015";
const RPC_URL = "https://soroban-testnet.stellar.org";
const HORIZON_URL = "https://horizon-testnet.stellar.org";
const CONTRACT_ID = "CAIKXK5LVOV2XK5LVOV2XK5LVOV2XK5LVOV2XK5LVOV2XK5LVOV2XCCM";
const CREATOR_ADDRESS =
  "GAYM3TONZXG43TONZXG43TONZXG43TONZXG43TONZXG43TONZXG426HG";
const MISSING_ACCOUNT =
  "GBMISSINGACCOUNTFORTESTSONLYXXXXXXXXXXXXXXXXXXXXXXXXXXX";
// Valid Stellar contract address for the token
const TOKEN_ADDRESS =
  "CAIKXK5LVOV2XK5LVOV2XK5LVOV2XK5LVOV2XK5LVOV2XK5LVOV2XCCM";

/** Marks a number that the contract encodes as u32 (scValToNative → number). */
const u32 = (n: number) => ({ __u32: n }) as const;

/** Encode a fixture value as an ScVal. Plain objects become symbol-keyed maps. */
function toScVal(value: unknown): xdr.ScVal {
  if (value !== null && typeof value === "object" && "__u32" in value) {
    return nativeToScVal((value as { __u32: number }).__u32, { type: "u32" });
  }
  if (Array.isArray(value)) {
    return xdr.ScVal.scvVec(value.map(toScVal));
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(
      ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0),
    );
    return xdr.ScVal.scvMap(
      entries.map(
        ([key, val]) =>
          new xdr.ScMapEntry({
            key: nativeToScVal(key, { type: "symbol" }),
            val: toScVal(val),
          }),
      ),
    );
  }
  return nativeToScVal(value as Parameters<typeof nativeToScVal>[0]);
}

/** A minimal, valid SorobanTransactionData so prepareTransaction can assemble. */
const TX_DATA_XDR = new xdr.SorobanTransactionData({
  ext: new xdr.SorobanTransactionDataExt(0),
  resources: new xdr.SorobanResources({
    footprint: new xdr.LedgerFootprint({ readOnly: [], readWrite: [] }),
    instructions: 0,
    diskReadBytes: 0,
    writeBytes: 0,
  }),
  resourceFee: xdr.Int64.fromString("0"),
}).toXDR("base64");

function simulationOk(retval: unknown) {
  return {
    latestLedger: 1000,
    events: [],
    minResourceFee: "100",
    transactionData: TX_DATA_XDR,
    results: [{ auth: [], xdr: toScVal(retval).toXDR("base64") }],
  };
}

function simulationError(message: string) {
  return { latestLedger: 1000, events: [], error: message };
}

// ── MSW server: RPC + Horizon ────────────────────────────────────────────────

type RpcHandler = (params: unknown) => unknown;

/** Per-test JSON-RPC method handlers. Reset before every test. */
let rpcHandlers: Record<string, RpcHandler> = {};
/** JSON-RPC method names received, in order. */
let rpcCalls: string[] = [];
/** When set, every RPC call fails with this HTTP status. */
let rpcHttpStatus: number | null = null;

const rpcEndpoint = http.post(RPC_URL, async ({ request }) => {
  const body = (await request.json()) as {
    id: number;
    method: string;
    params: unknown;
  };
  rpcCalls.push(body.method);

  if (rpcHttpStatus !== null) {
    return HttpResponse.json(
      { error: "upstream unavailable" },
      { status: rpcHttpStatus },
    );
  }

  const handler = rpcHandlers[body.method];
  if (!handler) {
    return HttpResponse.json({
      jsonrpc: "2.0",
      id: body.id,
      error: { code: -32601, message: `no mock for ${body.method}` },
    });
  }

  return HttpResponse.json({
    jsonrpc: "2.0",
    id: body.id,
    result: await handler(body.params),
  });
});

const horizonAccount = http.get(
  `${HORIZON_URL}/accounts/:accountId`,
  ({ params }) => {
    if (params.accountId === MISSING_ACCOUNT) {
      return HttpResponse.json(
        { type: "not_found", title: "Resource Missing", status: 404 },
        { status: 404 },
      );
    }
    const accountId = String(params.accountId);
    return HttpResponse.json({
      id: accountId,
      account_id: accountId,
      sequence: "100",
      subentry_count: 0,
      num_sponsoring: 0,
      num_sponsored: 0,
      balances: [],
      signers: [],
      data_attr: {},
      flags: {
        auth_required: false,
        auth_revocable: false,
        auth_immutable: false,
      },
      thresholds: { low_threshold: 0, med_threshold: 0, high_threshold: 0 },
    });
  },
);

const server = setupServer(rpcEndpoint, horizonAccount);

// ── Helpers ──────────────────────────────────────────────────────────────────

function makeClient() {
  return new FmcClient({
    contractId: CONTRACT_ID,
    rpcUrl: RPC_URL,
    networkPassphrase: PASSPHRASE,
    horizonUrl: HORIZON_URL,
  });
}

function callsTo(method: string): number {
  return rpcCalls.filter((m) => m === method).length;
}

/** A real, parseable transaction envelope (the SDK decodes it on getTransaction). */
const ENVELOPE_XDR =
  "AAAAAgAAAAA7aie8zrakLWKjqNAqbw1zZTIVdx3iQ6Y6wEihi1naKQAAAGQAAAAAAAAAAgAAAAEAAAAAAAAAAAAAAABrJqULAAAAAAAAAAEAAAAAAAAACwAAAAAAAAACAAAAAAAAAAA=";
/** A successful TransactionResult with an empty result set. */
const RESULT_XDR = "AAAAAAAAAGQAAAAAAAAAAAAAAAA=";
/** An empty v3 TransactionMeta. */
const RESULT_META_XDR = "AAAAAwAAAAAAAAAAAAAAAAAAAAAAAAAA";

/**
 * Transaction status payload for getTransaction. Full XDR is included for
 * every status because the SDK decodes it whenever a transaction is found.
 */
function txStatus(status: "NOT_FOUND" | "SUCCESS" | "FAILED") {
  return {
    status,
    txHash: "TX_HASH_123",
    latestLedger: 1000,
    latestLedgerCloseTime: "0",
    oldestLedger: 1,
    oldestLedgerCloseTime: "0",
    ledger: 1000,
    createdAt: "0",
    applicationOrder: 1,
    feeBump: false,
    envelopeXdr: ENVELOPE_XDR,
    resultXdr: RESULT_XDR,
    resultMetaXdr: RESULT_META_XDR,
  };
}

const sendPending = {
  status: "PENDING",
  hash: "TX_HASH_123",
  latestLedger: 1000,
  latestLedgerCloseTime: "0",
};

// ── Lifecycle ────────────────────────────────────────────────────────────────

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  rpcHandlers = {};
  rpcCalls = [];
  rpcHttpStatus = null;
  jest.clearAllMocks();

  // Transaction polling sleeps 1.5s between attempts. Collapse only that delay
  // so the retry loop is exercised without slowing the suite.
  const realSetTimeout = global.setTimeout;
  jest
    .spyOn(global, "setTimeout")
    .mockImplementation(((
      fn: (...a: unknown[]) => void,
      ms?: number,
      ...rest: unknown[]
    ) =>
      realSetTimeout(fn, ms === 1500 ? 0 : ms, ...rest)) as typeof setTimeout);
});

afterEach(() => {
  server.resetHandlers();
  jest.restoreAllMocks();
});

// ── Tests ────────────────────────────────────────────────────────────────────

describe("FmcClient — Soroban Integration Tests", () => {
  // ── Constructor ────────────────────────────────────────────────────────

  describe("constructor", () => {
    it("creates a client with valid config", () => {
      const client = makeClient();
      expect(client).toBeInstanceOf(FmcClient);
    });

    it("performs no network I/O on construction", () => {
      makeClient();
      expect(rpcCalls).toEqual([]);
    });
  });

  // ── View Methods ──────────────────────────────────────────────────────

  describe("getStats", () => {
    it("decodes simulation XDR into typed CampaignStats", async () => {
      rpcHandlers.simulateTransaction = () =>
        simulationOk({
          total_raised: 5_000_000_000n,
          goal: 10_000_000_000n,
          progress_bps: u32(5000),
          contributor_count: u32(42),
          average_contribution: 119_047_619n,
          largest_contribution: 2_000_000_000n,
        });

      const stats = await makeClient().getStats();

      expect(stats.raisedXlm).toBe(500);
      expect(stats.goalXlm).toBe(1000);
      expect(stats.progressPercent).toBe(50);
      expect(stats.contributorCount).toBe(42);
      expect(stats.raisedStroops).toBe(5_000_000_000n);
      expect(stats.goalStroops).toBe(10_000_000_000n);
      expect(callsTo("simulateTransaction")).toBe(1);
    });

    it("handles zero-raised campaign", async () => {
      rpcHandlers.simulateTransaction = () =>
        simulationOk({
          total_raised: 0n,
          goal: 1_000_000_000n,
          progress_bps: u32(0),
          contributor_count: u32(0),
          average_contribution: 0n,
          largest_contribution: 0n,
        });

      const stats = await makeClient().getStats();
      expect(stats.raisedXlm).toBe(0);
      expect(stats.contributorCount).toBe(0);
    });

    it("surfaces simulation errors through the public client facade", async () => {
      rpcHandlers.simulateTransaction = () =>
        simulationError("contract returned an error");

      await expect(makeClient().getStats()).rejects.toThrow(
        "contract returned an error",
      );
    });
  });

  describe("getCampaignInfo", () => {
    it("decodes simulation XDR into typed CampaignInfo", async () => {
      rpcHandlers.simulateTransaction = () =>
        simulationOk({
          creator: CREATOR_ADDRESS,
          token: "native",
          goal: 10_000_000_000n,
          deadline: BigInt(Math.floor(Date.now() / 1000) + 86400),
          min_contribution: 10_000_000n,
          max_contribution: 5_000_000_000n,
          title: "Test Campaign",
          description: "A test",
          status: "Active",
          category: "Technology",
          has_platform_config: false,
          platform_fee_bps: u32(0),
        });

      const info = await makeClient().getCampaignInfo();

      expect(info.creator).toBe(CREATOR_ADDRESS);
      expect(info.token).toBe("native");
      expect(info.goalXlm).toBe(1000);
      expect(info.title).toBe("Test Campaign");
      expect(info.status).toBe("Active");
      expect(info.category).toBe("Technology");
      expect(info.deadline).toBeInstanceOf(Date);
      expect(info.minContributionXlm).toBe(1);
      expect(info.maxContributionXlm).toBe(500);
      expect(info.hasPlatformConfig).toBe(false);
    });
  });

  describe("getPerformanceMetrics", () => {
    it("decodes performance metrics from simulation", async () => {
      rpcHandlers.simulateTransaction = () =>
        simulationOk({
          success_rate_bps: u32(9500),
          contribution_velocity: 100_000_000n,
          trending: u32(1),
          milestones_reached: u32(3),
          total_milestones: u32(5),
          time_elapsed: 86400n,
          estimated_time_to_goal: 172800n,
          average_daily_contribution: 50_000_000n,
        });

      const metrics = await makeClient().getPerformanceMetrics();

      expect(metrics.successRateBps).toBe(9500);
      expect(metrics.contributionVelocityXlm).toBe(10);
      expect(metrics.trending).toBe(1);
      expect(metrics.milestonesReached).toBe(3);
      expect(metrics.totalMilestones).toBe(5);
      expect(metrics.timeElapsedSeconds).toBe(86400);
      expect(metrics.estimatedSecondsToGoal).toBe(172800);
    });
  });

  describe("getContribution", () => {
    it("returns 0 for an address that has never contributed", async () => {
      rpcHandlers.simulateTransaction = () => simulationOk(0n);

      const amount = await makeClient().getContribution(CREATOR_ADDRESS);
      expect(amount).toBe(0);
    });

    it("returns the contribution amount in XLM", async () => {
      rpcHandlers.simulateTransaction = () => simulationOk(500_000_000n);

      const amount = await makeClient().getContribution(CREATOR_ADDRESS);
      expect(amount).toBe(50);
    });
  });

  describe("isContributor", () => {
    it("returns false for a non-contributor", async () => {
      rpcHandlers.simulateTransaction = () => simulationOk(false);

      expect(await makeClient().isContributor(CREATOR_ADDRESS)).toBe(false);
    });

    it("returns true for a contributor", async () => {
      rpcHandlers.simulateTransaction = () => simulationOk(true);

      expect(await makeClient().isContributor(CREATOR_ADDRESS)).toBe(true);
    });
  });

  describe("listContributors", () => {
    it("returns a list of contributor addresses", async () => {
      rpcHandlers.simulateTransaction = () => simulationOk([CREATOR_ADDRESS]);

      const result = await makeClient().listContributors({
        offset: 0,
        limit: 10,
      });
      expect(result).toEqual([CREATOR_ADDRESS]);
    });

    it("returns empty list for no contributors", async () => {
      rpcHandlers.simulateTransaction = () => simulationOk([]);

      const result = await makeClient().listContributors({
        offset: 0,
        limit: 10,
      });
      expect(result).toEqual([]);
    });
  });

  describe("getMatchingConfig", () => {
    it("returns null when no matching pool is configured", async () => {
      rpcHandlers.simulateTransaction = () => simulationOk(null);

      expect(await makeClient().getMatchingConfig()).toBeNull();
    });

    it("decodes matching configuration", async () => {
      rpcHandlers.simulateTransaction = () =>
        simulationOk({
          sponsor: CREATOR_ADDRESS,
          match_ratio: u32(5000),
          max_match: 1_000_000_000n,
        });

      const config = await makeClient().getMatchingConfig();
      expect(config).not.toBeNull();
      expect(config!.matchRatioBps).toBe(5000);
      expect(config!.maxMatchXlm).toBe(100);
    });
  });

  describe("getTotalMatched", () => {
    it("returns matched amount in XLM", async () => {
      rpcHandlers.simulateTransaction = () => simulationOk(250_000_000n);

      expect(await makeClient().getTotalMatched()).toBe(25);
    });
  });

  describe("getMatchingPool", () => {
    it("returns remaining pool in XLM", async () => {
      rpcHandlers.simulateTransaction = () => simulationOk(750_000_000n);

      expect(await makeClient().getMatchingPool()).toBe(75);
    });
  });

  // ── Error Surfacing (view path) ───────────────────────────────────────

  describe("contract error surfacing", () => {
    it("surfaces contract error #2 (Campaign ended) as FmcContractError", async () => {
      rpcHandlers.simulateTransaction = () =>
        simulationError("HostError: Error(Contract, #2)\n\nEvent log");

      const err = await makeClient()
        .getStats()
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(FmcContractError);
      expect(err).toMatchObject({ code: 2, message: "Campaign has ended." });
    });

    it("surfaces contract error #7 (Not active) as FmcContractError", async () => {
      rpcHandlers.simulateTransaction = () =>
        simulationError("HostError: Error(Contract, #7)");

      await expect(makeClient().getStats()).rejects.toThrow(FmcContractError);
    });

    it("surfaces contract error #9 (Below minimum) as FmcContractError", async () => {
      rpcHandlers.simulateTransaction = () =>
        simulationError("HostError: Error(Contract, #9)");

      await expect(makeClient().getStats()).rejects.toThrow(FmcContractError);
    });

    it("surfaces unknown contract errors with generic message", async () => {
      rpcHandlers.simulateTransaction = () =>
        simulationError("HostError: Error(Contract, #999)");

      const err = await makeClient()
        .getStats()
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(FmcContractError);
      expect(err).toMatchObject({ code: 999, message: "Contract error 999." });
    });

    it("surfaces non-contract errors as plain Error", async () => {
      rpcHandlers.simulateTransaction = () =>
        simulationError("Some network error occurred\nat line 1");

      const err = await makeClient()
        .getStats()
        .catch((e: unknown) => e);
      expect(err).not.toBeInstanceOf(FmcContractError);
      expect(err).toBeInstanceOf(Error);
      expect((err as Error).message).toBe("Some network error occurred");
    });
  });

  // ── Transport and lookup failures ─────────────────────────────────────

  describe("transport failures", () => {
    it("surfaces an RPC HTTP 500 as an error and does not retry view calls", async () => {
      rpcHttpStatus = 500;

      await expect(makeClient().getStats()).rejects.toThrow();
      expect(callsTo("simulateTransaction")).toBe(1);
    });

    it("surfaces a missing Horizon account before any RPC call", async () => {
      rpcHandlers.simulateTransaction = () => simulationOk(null);

      await expect(
        makeClient().contribute({
          contributor: MISSING_ACCOUNT,
          amountXlm: 1,
          tokenId: TOKEN_ADDRESS,
          signTx: async (x: string) => x,
        }),
      ).rejects.toThrow();
      expect(callsTo("simulateTransaction")).toBe(0);
      expect(callsTo("sendTransaction")).toBe(0);
    });
  });

  // ── Write Method Lifecycle ────────────────────────────────────────────

  describe("contribute (write method)", () => {
    beforeEach(() => {
      rpcHandlers.simulateTransaction = () => simulationOk(null);
      rpcHandlers.sendTransaction = () => sendPending;
      rpcHandlers.getTransaction = () => txStatus("SUCCESS");
    });

    it("builds, prepares, signs, submits, and polls the transaction", async () => {
      const signTx = jest.fn(async (xdrString: string) => xdrString);

      const hash = await makeClient().contribute({
        contributor: CREATOR_ADDRESS,
        amountXlm: 10,
        tokenId: TOKEN_ADDRESS,
        signTx,
      });

      expect(hash).toBe("TX_HASH_123");
      expect(signTx).toHaveBeenCalledTimes(1);
      expect(signTx).toHaveBeenCalledWith(expect.any(String));
      expect(callsTo("simulateTransaction")).toBe(1);
      expect(callsTo("sendTransaction")).toBe(1);
      expect(callsTo("getTransaction")).toBe(1);
    });

    it("retries polling while the transaction is NOT_FOUND, then resolves", async () => {
      const statuses: Array<"NOT_FOUND" | "SUCCESS"> = [
        "NOT_FOUND",
        "NOT_FOUND",
        "SUCCESS",
      ];
      rpcHandlers.getTransaction = () =>
        txStatus(statuses.shift() ?? "SUCCESS");

      const hash = await makeClient().contribute({
        contributor: CREATOR_ADDRESS,
        amountXlm: 10,
        tokenId: TOKEN_ADDRESS,
        signTx: async (x: string) => x,
      });

      expect(hash).toBe("TX_HASH_123");
      expect(callsTo("getTransaction")).toBe(3);
    });

    it("gives up after 20 polls with a timeout error", async () => {
      rpcHandlers.getTransaction = () => txStatus("NOT_FOUND");

      await expect(
        makeClient().contribute({
          contributor: CREATOR_ADDRESS,
          amountXlm: 10,
          tokenId: TOKEN_ADDRESS,
          signTx: async (x: string) => x,
        }),
      ).rejects.toThrow("Transaction not confirmed after polling: TX_HASH_123");
      expect(callsTo("getTransaction")).toBe(20);
    });

    it("reports an on-chain failure without further polling", async () => {
      rpcHandlers.getTransaction = () => txStatus("FAILED");

      await expect(
        makeClient().contribute({
          contributor: CREATOR_ADDRESS,
          amountXlm: 10,
          tokenId: TOKEN_ADDRESS,
          signTx: async (x: string) => x,
        }),
      ).rejects.toThrow("Transaction failed on-chain: TX_HASH_123");
      expect(callsTo("getTransaction")).toBe(1);
    });

    it("maps a contract rejection from simulation to FmcContractError and never submits", async () => {
      rpcHandlers.simulateTransaction = () =>
        simulationError("HostError: Error(Contract, #2)\n\nEvent log");

      const err = await makeClient()
        .contribute({
          contributor: CREATOR_ADDRESS,
          amountXlm: 10,
          tokenId: TOKEN_ADDRESS,
          signTx: async (x: string) => x,
        })
        .catch((e: unknown) => e);

      expect(err).toBeInstanceOf(FmcContractError);
      expect(err).toMatchObject({ code: 2 });
      expect(callsTo("sendTransaction")).toBe(0);
    });

    it("surfaces non-contract simulation failures as a plain Error", async () => {
      rpcHandlers.simulateTransaction = () =>
        simulationError(
          "Transaction simulation failed: insufficient resources",
        );

      const err = await makeClient()
        .contribute({
          contributor: CREATOR_ADDRESS,
          amountXlm: 10,
          tokenId: TOKEN_ADDRESS,
          signTx: async (x: string) => x,
        })
        .catch((e: unknown) => e);

      expect(err).not.toBeInstanceOf(FmcContractError);
      expect((err as Error).message).toContain("insufficient resources");
    });

    it("does not call the wallet when simulation fails", async () => {
      rpcHandlers.simulateTransaction = () =>
        simulationError("HostError: Error(Contract, #9)");
      const signTx = jest.fn(async (x: string) => x);

      await makeClient()
        .contribute({
          contributor: CREATOR_ADDRESS,
          amountXlm: 0.1,
          tokenId: TOKEN_ADDRESS,
          signTx,
        })
        .catch(() => undefined);

      expect(signTx).not.toHaveBeenCalled();
    });
  });

  // ── Other write methods and history ───────────────────────────────────

  describe("write methods (creator, refund and matching flows)", () => {
    /** Name of the contract function encoded in a signed transaction envelope. */
    function invokedFunction(envelopeXdr: string): string {
      const tx = TransactionBuilder.fromXDR(
        envelopeXdr,
        PASSPHRASE,
      ) as Transaction;
      const op = tx.operations[0] as unknown as { func: xdr.HostFunction };
      return op.func.invokeContract().functionName().toString();
    }

    beforeEach(() => {
      rpcHandlers.simulateTransaction = () => simulationOk(null);
      rpcHandlers.sendTransaction = () => sendPending;
      rpcHandlers.getTransaction = () => txStatus("SUCCESS");
    });

    it("withdraw invokes the contract's withdraw function and returns the hash", async () => {
      const signTx = jest.fn(async (x: string) => x);

      const hash = await makeClient().withdraw({
        creator: CREATOR_ADDRESS,
        signTx,
      });

      expect(hash).toBe("TX_HASH_123");
      expect(invokedFunction(signTx.mock.calls[0][0])).toBe("withdraw");
    });

    it("refundSingle invokes refund_single for the contributor", async () => {
      const signTx = jest.fn(async (x: string) => x);

      const hash = await makeClient().refundSingle({
        contributor: CREATOR_ADDRESS,
        signTx,
      });

      expect(hash).toBe("TX_HASH_123");
      expect(invokedFunction(signTx.mock.calls[0][0])).toBe("refund_single");
    });

    it("cancelCampaign invokes cancel_campaign", async () => {
      const signTx = jest.fn(async (x: string) => x);

      await makeClient().cancelCampaign({ creator: CREATOR_ADDRESS, signTx });

      expect(invokedFunction(signTx.mock.calls[0][0])).toBe("cancel_campaign");
    });

    it("setupMatching invokes setup_matching with the sponsor as signer", async () => {
      const signTx = jest.fn(async (x: string) => x);

      const hash = await makeClient().setupMatching({
        sponsorAddress: CREATOR_ADDRESS,
        matchRatioBps: 5000,
        maxMatchXlm: 100,
        signTx,
      });

      expect(hash).toBe("TX_HASH_123");
      expect(invokedFunction(signTx.mock.calls[0][0])).toBe("setup_matching");
    });

    it("refundMatchingSponsor invokes refund_matching_sponsor", async () => {
      const signTx = jest.fn(async (x: string) => x);

      await makeClient().refundMatchingSponsor({
        creatorAddress: CREATOR_ADDRESS,
        signTx,
      });

      expect(invokedFunction(signTx.mock.calls[0][0])).toBe(
        "refund_matching_sponsor",
      );
    });

    it("reports a rejected submission as an error and does not poll", async () => {
      rpcHandlers.sendTransaction = () => ({
        status: "ERROR",
        hash: "TX_HASH_123",
        latestLedger: 1000,
        latestLedgerCloseTime: "0",
        errorResultXdr: RESULT_XDR,
      });

      const err = await makeClient()
        .withdraw({ creator: CREATOR_ADDRESS, signTx: async (x: string) => x })
        .catch((e: unknown) => e);

      expect(err).toBeInstanceOf(Error);
      expect(err).not.toBeInstanceOf(FmcContractError);
      expect(callsTo("getTransaction")).toBe(0);
    });
  });

  describe("getContributionHistory", () => {
    it("decodes each history entry into XLM, a Date and a running total", async () => {
      rpcHandlers.simulateTransaction = () =>
        simulationOk([
          {
            amount: 5_000_000_000n,
            timestamp: 1_700_000_000n,
            running_total: 5_000_000_000n,
          },
          {
            amount: 2_500_000_000n,
            timestamp: 1_700_000_500n,
            running_total: 7_500_000_000n,
          },
        ]);

      const history =
        await makeClient().getContributionHistory(CREATOR_ADDRESS);

      expect(history).toHaveLength(2);
      expect(history[0].amountXlm).toBe(500);
      expect(history[0].timestamp).toEqual(new Date(1_700_000_000 * 1000));
      expect(history[1].amountXlm).toBe(250);
    });
  });

  // ── parseAndThrow ─────────────────────────────────────────────────────

  describe("parseAndThrow — contract error parsing", () => {
    it("parses error code from Soroban error string", () => {
      expect(() => parseAndThrow("Error(Contract, #2)")).toThrow(
        FmcContractError,
      );
      expect(() => parseAndThrow("Error(Contract, #2)")).toThrow(
        "Campaign has ended",
      );
    });

    it("parses all known error codes", () => {
      const errorCodes: [number, string][] = [
        [1, "already initialized"],
        [2, "Campaign has ended"],
        [3, "still active"],
        [4, "not been reached"],
        [5, "refunds are not available"],
        [6, "Arithmetic overflow"],
        [7, "not in Active status"],
        [8, "basis points exceed"],
        [9, "below the minimum"],
        [10, "Invalid deadline"],
        [11, "Campaign is paused"],
        [12, "Invalid goal"],
        [13, "Token is not accepted"],
        [14, "per-contributor cap"],
        [15, "whitelist-only"],
        [16, "blacklisted"],
        [22, "Partial refund exceeds"],
        [24, "Emergency withdrawal is locked"],
        [25, "Rate limit exceeded"],
        [26, "Message is too long"],
        [33, "Unauthorized"],
        [37, "already voted"],
        [39, "not the campaign creator"],
      ];

      for (const [code, expectedSubstring] of errorCodes) {
        const errorStr = `Error(Contract, #${code})`;
        try {
          parseAndThrow(errorStr);
          fail(`Expected FmcContractError for code #${code}`);
        } catch (e) {
          expect(e).toBeInstanceOf(FmcContractError);
          expect((e as FmcContractError).code).toBe(code);
          expect((e as FmcContractError).message.toLowerCase()).toContain(
            expectedSubstring.toLowerCase(),
          );
        }
      }
    });

    it("throws plain Error for unrecognized format", () => {
      expect(() => parseAndThrow("Something went wrong")).toThrow(Error);
    });

    it("throws plain Error for empty string", () => {
      expect(() => parseAndThrow("")).toThrow(Error);
    });
  });

  // ── FmcContractError class ────────────────────────────────────────────

  describe("FmcContractError", () => {
    it("has the correct name", () => {
      const err = new FmcContractError(2, "Campaign has ended");
      expect(err.name).toBe("FmcContractError");
    });

    it("carries the numeric code", () => {
      const err = new FmcContractError(7, "Not active");
      expect(err.code).toBe(7);
    });

    it("is an instance of Error", () => {
      const err = new FmcContractError(1, "Init");
      expect(err).toBeInstanceOf(Error);
    });

    it("has the message accessible", () => {
      const err = new FmcContractError(26, "Message is too long");
      expect(err.message).toBe("Message is too long");
    });
  });

  // ── SDK Utility Functions ─────────────────────────────────────────────

  describe("xlmToStroops / stroopsToXlm round-trip", () => {
    it("round-trips through common values", () => {
      const values = [0, 0.01, 1, 10.5, 100, 999.9999999];
      for (const xlm of values) {
        expect(stroopsToXlm(xlmToStroops(xlm))).toBeCloseTo(xlm, 6);
      }
    });

    it("handles boundary values", () => {
      expect(xlmToStroops(0)).toBe(0n);
      expect(stroopsToXlm(0n)).toBe(0);
      expect(xlmToStroops(0.0000001)).toBe(1n);
    });

    it("xlmToStroops rounds to nearest stroop", () => {
      expect(xlmToStroops(1.00000005)).toBe(10_000_001n);
      expect(xlmToStroops(1.00000004)).toBe(10_000_000n);
    });
  });

  describe("STROOPS_PER_XLM", () => {
    it("equals 10_000_000n", () => {
      expect(STROOPS_PER_XLM).toBe(10_000_000n);
    });
  });

  describe("bpsToPercent", () => {
    it("formats edge cases", () => {
      expect(bpsToPercent(0)).toBe("0%");
      expect(bpsToPercent(10_000)).toBe("100%");
      expect(bpsToPercent(1)).toBe("0.01%");
      expect(bpsToPercent(9999)).toBe("99.99%");
      expect(bpsToPercent(5000)).toBe("50%");
    });
  });

  describe("unixToDate", () => {
    it("converts number and bigint timestamps", () => {
      const ts = 1_700_000_000;
      expect(unixToDate(ts).getTime()).toBe(ts * 1000);
      expect(unixToDate(BigInt(ts)).getTime()).toBe(ts * 1000);
    });
  });

  describe("daysUntil", () => {
    it("returns 0 for past dates", () => {
      const past = new Date(Date.now() - 86_400_000);
      expect(daysUntil(past)).toBe(0);
    });

    it("returns 0 for today", () => {
      const today = new Date(Date.now() + 1000);
      expect(daysUntil(today)).toBe(0);
    });

    it("returns correct count for future dates", () => {
      const threeDays = new Date(Date.now() + 3 * 86_400_000 + 1000);
      expect(daysUntil(threeDays)).toBe(3);
    });
  });
});

// ── Argument Encoding Tests ──────────────────────────────────────────────────

describe("Argument Encoding", () => {
  it("encodes Stellar address to ScVal", () => {
    const addr = new Address(CREATOR_ADDRESS);
    const scVal = addr.toScVal();
    expect(scVal).toBeDefined();
  });

  it("encodes i128 amount via nativeToScVal", () => {
    const scVal = nativeToScVal(1_000_000_000n, { type: "i128" });
    expect(scVal).toBeDefined();
  });

  it("encodes u32 via nativeToScVal", () => {
    const scVal = nativeToScVal(5000, { type: "u32" });
    expect(scVal).toBeDefined();
  });

  it("encodes string via nativeToScVal", () => {
    const scVal = nativeToScVal("Hello World", { type: "string" });
    expect(scVal).toBeDefined();
  });

  it("round-trips xlmToStroops precision at boundary", () => {
    const stroops = xlmToStroops(0.0000001);
    expect(stroops).toBe(1n);
    expect(stroopsToXlm(stroops)).toBeCloseTo(0.0000001, 10);
  });

  it("handles large amounts without overflow", () => {
    const large = xlmToStroops(1_000_000);
    expect(large).toBe(10_000_000_000_000n);
    expect(stroopsToXlm(large)).toBe(1_000_000);
  });
});
