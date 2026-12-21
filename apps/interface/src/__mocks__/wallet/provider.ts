/** WalletProvider mock factory (see stellarWallet.ts). */

import { MOCK_PUBLIC_KEY } from "./types";
import type {
  MockWalletProviderConfig,
  WalletProvider,
  WalletProviderState,
} from "./types";
import { fakeSign, sleep } from "./adapter";

// ── WalletProvider mock ───────────────────────────────────────────────────────

/**
 * Creates a mock implementing the higher-level {@link WalletProvider}.
 *
 * Tracks `state` and `publicKey` internally, mirroring the real provider's
 * behaviour so components that depend on `WalletProvider` can be tested
 * without a browser extension.
 *
 * @example
 * ```ts
 * const provider = createMockWalletProvider();
 * expect(provider.state).toBe("idle");
 * await provider.connect();
 * expect(provider.state).toBe("connected");
 * ```
 */
export function createMockWalletProvider(
  config: MockWalletProviderConfig = {},
): WalletProvider & {
  connect: jest.Mock;
  disconnect: jest.Mock;
  signTransaction: jest.Mock;
  getNetworkDetails: jest.Mock;
  onStateChange: jest.Mock;
} {
  const {
    initialState = "idle",
    publicKey: configPublicKey = MOCK_PUBLIC_KEY,
    connectError,
    signError,
    networkName = "TESTNET",
    delay = 0,
  } = config;

  let _state: WalletProviderState = initialState;
  let _publicKey: string | null =
    initialState === "connected" ? configPublicKey : null;

  type StateListener = (
    state: WalletProviderState,
    publicKey: string | null,
  ) => void;
  const _listeners = new Set<StateListener>();

  const notify = (): void => {
    _listeners.forEach((fn) => fn(_state, _publicKey));
  };

  const maybeDelay = (): Promise<void> =>
    delay > 0 ? sleep(delay) : Promise.resolve();

  const connect = jest.fn(async (): Promise<string> => {
    await maybeDelay();
    if (connectError) {
      _state = "error";
      notify();
      throw new Error(connectError);
    }
    _state = "connected";
    _publicKey = configPublicKey;
    notify();
    return configPublicKey;
  });

  const disconnect = jest.fn(async (): Promise<void> => {
    await maybeDelay();
    _state = "idle";
    _publicKey = null;
    notify();
  });

  const signTransaction = jest.fn(async (xdr: string): Promise<string> => {
    await maybeDelay();
    if (signError) throw new Error(signError);
    return fakeSign(xdr);
  });

  const getNetworkDetails = jest.fn(async (): Promise<string> => {
    await maybeDelay();
    return networkName;
  });

  const onStateChange = jest.fn((callback: StateListener): (() => void) => {
    _listeners.add(callback);
    return () => _listeners.delete(callback);
  });

  return {
    get state() {
      return _state;
    },
    get publicKey() {
      return _publicKey;
    },
    connect,
    disconnect,
    signTransaction,
    getNetworkDetails,
    onStateChange,
  };
}
