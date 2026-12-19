/** WalletAdapter mock factory (see stellarWallet.ts). */

import { MOCK_PUBLIC_KEY, TESTNET_PASSPHRASE } from "./types";
import type { MockWalletAdapterConfig } from "./types";
import type {
  WalletAdapter,
  WalletNetwork,
  AccountChange,
  Unsubscribe,
} from "@fund-my-cause/sdk/wallet";

// ── Internal helpers ──────────────────────────────────────────────────────────

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** Builds a deterministic fake-signed XDR so callers can assert the value. */
export const fakeSign = (xdr: string): string => `signed::${xdr}`;

// ── WalletAdapter mock ────────────────────────────────────────────────────────

/**
 * Creates a Jest-spy-equipped mock implementing {@link WalletAdapter}.
 *
 * All methods are `jest.fn()` implementations — callers can inspect call
 * counts, override return values, or throw per-test.
 *
 * @example
 * ```ts
 * const wallet = createMockWalletAdapter({ signError: "User rejected" });
 * await expect(wallet.signTransaction("xdr", TESTNET_PASSPHRASE))
 *   .rejects.toThrow("User rejected");
 * ```
 */
export function createMockWalletAdapter(
  config: MockWalletAdapterConfig = {},
): jest.Mocked<WalletAdapter> {
  const {
    publicKey = MOCK_PUBLIC_KEY,
    connectError,
    signError,
    disconnectError,
    network = { network: "TESTNET", networkPassphrase: TESTNET_PASSPHRASE },
    name = "MockWallet",
    delay = 0,
  } = config;

  const maybeDelay = (): Promise<void> =>
    delay > 0 ? sleep(delay) : Promise.resolve();

  const connect = jest.fn(async (): Promise<string> => {
    await maybeDelay();
    if (connectError) throw new Error(connectError);
    return publicKey;
  });

  const signTransaction = jest.fn(
    async (xdr: string, _networkPassphrase: string): Promise<string> => {
      await maybeDelay();
      if (signError) throw new Error(signError);
      return fakeSign(xdr);
    },
  );

  const disconnect = jest.fn(async (): Promise<void> => {
    await maybeDelay();
    if (disconnectError) throw new Error(disconnectError);
  });

  const getNetwork = jest.fn(async (): Promise<WalletNetwork | null> => {
    await maybeDelay();
    return network;
  });

  const onAccountChange = jest.fn(
    (_callback: (change: AccountChange) => void): Unsubscribe => {
      return jest.fn(); // no-op unsubscribe
    },
  );

  return {
    name,
    connect,
    signTransaction,
    disconnect,
    getNetwork,
    onAccountChange,
  } as unknown as jest.Mocked<WalletAdapter>;
}
