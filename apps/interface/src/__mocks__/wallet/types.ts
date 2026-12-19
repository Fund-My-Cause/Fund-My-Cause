/** Constants and type replicas for the wallet mock (see stellarWallet.ts). */

// ── Constants ─────────────────────────────────────────────────────────────────

/** Default mock public key — a valid-length G-prefixed Stellar address. */
export const MOCK_PUBLIC_KEY =
  "GMOCKWALLET000000000000000000000000000000000000000000000";

/** Stellar testnet network passphrase. */
export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";

/** Stellar mainnet network passphrase. */
export const MAINNET_PASSPHRASE =
  "Public Global Stellar Network ; September 2015";

// ── WalletProvider types (replicated from sdks/js/src/walletProvider.ts) ──────
// Defined here to avoid a cross-package relative import that breaks
// jest moduleResolution in the apps/interface test environment.

export type WalletProviderState = "idle" | "pending" | "connected" | "error";

/** Subset of WalletProvider needed by the mock. */
export interface WalletProvider {
  state: WalletProviderState;
  publicKey: string | null;
  connect(): Promise<string>;
  disconnect(): Promise<void>;
  signTransaction(xdr: string): Promise<string>;
  getNetworkDetails(): Promise<string>;
  onStateChange(
    callback: (state: WalletProviderState, publicKey: string | null) => void,
  ): () => void;
}

/**
 * Shape of the value returned by the `useWallet` hook / wallet context.
 *
 * Mirrors the public surface of `apps/interface/src/hooks/useWallet.ts` so
 * tests can render components against a mocked context without importing the
 * real hook (and therefore without touching `@stellar/freighter-api`).
 */
export interface WalletContextValue {
  /** Current connection state. */
  state: WalletProviderState;
  /** Connected public key, or `null` when disconnected. */
  publicKey: string | null;
  /** `true` while a connect/disconnect/sign operation is in flight. */
  isConnecting: boolean;
  /** `true` when `state === "connected"` and a public key is present. */
  isConnected: boolean;
  /** Last error message, if any. */
  error: string | null;
  /** Connects the wallet and resolves with the public key. */
  connect(): Promise<string>;
  /** Disconnects the wallet. */
  disconnect(): Promise<void>;
  /** Signs a transaction XDR, resolving with the signed XDR. */
  signTransaction(xdr: string): Promise<string>;
  /** Clears the last error. */
  clearError(): void;
}

// ── Configuration types ───────────────────────────────────────────────────────

/**
 * Configuration options for {@link createMockWalletAdapter}.
 */
export interface MockWalletAdapterConfig {
  /**
   * Public key returned by `connect()`.
   * @default MOCK_PUBLIC_KEY
   */
  publicKey?: string;

  /** If set, `connect()` rejects with this message. */
  connectError?: string;

  /** If set, `signTransaction()` rejects with this message. */
  signError?: string;

  /** If set, `disconnect()` rejects with this message. */
  disconnectError?: string;

  /**
   * Network details returned by `getNetwork()`.
   * Defaults to testnet.
   */
  network?: WalletNetwork;

  /**
   * Human-readable wallet name.
   * @default "MockWallet"
   */
  name?: string;

  /**
   * Optional artificial delay (ms) per async operation.
   * Useful for testing loading-state transitions.
   * @default 0
   */
  delay?: number;
}

/**
 * Configuration options for {@link createMockWalletProvider}.
 */
export interface MockWalletProviderConfig {
  /** @default "idle" */
  initialState?: WalletProviderState;

  /** Public key when connected. @default MOCK_PUBLIC_KEY */
  publicKey?: string;

  /** If set, `connect()` rejects with this message. */
  connectError?: string;

  /** If set, `signTransaction()` rejects with this message. */
  signError?: string;

  /** Network name returned by `getNetworkDetails()`. @default "TESTNET" */
  networkName?: string;

  /**
   * Artificial delay (ms) per async operation.
   * @default 0
   */
  delay?: number;
}

/**
 * Configuration options for {@link createMockWalletContextValue}.
 */
export interface MockWalletContextConfig {
  /** @default "idle" */
  initialState?: WalletProviderState;

  /** Public key when connected. @default MOCK_PUBLIC_KEY */
  publicKey?: string;

  /** If set, `connect()` rejects with this message. */
  connectError?: string;

  /** If set, `signTransaction()` rejects with this message. */
  signError?: string;

  /** If set, `disconnect()` rejects with this message. */
  disconnectError?: string;

  /**
   * Artificial delay (ms) per async operation.
   * @default 0
   */
  delay?: number;
}
