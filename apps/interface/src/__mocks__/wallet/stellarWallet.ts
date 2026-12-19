/**
 * Mock Stellar Wallet SDK
 * =======================
 * Provides fully in-process mocks for the wallet interfaces used throughout
 * `apps/interface`:
 *
 * - {@link WalletAdapter}  — from `@fund-my-cause/sdk/wallet` (low-level)
 * - {@link WalletProvider} — higher-level provider with state tracking
 *
 * ## Why this exists
 * Tests that exercise wallet-signing paths previously either:
 *   - skipped the wallet call entirely (poor coverage), or
 *   - called into the real `@stellar/freighter-api` which bridges to a browser
 *     extension via `window.postMessage` — causing tests to hang or fail
 *     non-deterministically in Node/jsdom.
 *
 * This mock eliminates both problems: all operations are resolved Promises,
 * fully configurable per-test, and **never** touch the network or the DOM
 * messaging APIs.
 *
 * ## Usage
 *
 * ```ts
 * import { createMockWalletAdapter, createMockWalletProvider } from
 *   '@/__mocks__/wallet/stellarWallet';
 *
 * // Basic — auto-approves everything
 * const wallet = createMockWalletAdapter();
 * const address = await wallet.connect(); // MOCK_PUBLIC_KEY
 * const signed  = await wallet.signTransaction("unsigned-xdr", TESTNET_PASSPHRASE);
 *
 * // Simulate user rejection
 * const wallet = createMockWalletAdapter({ connectError: "User rejected" });
 * await expect(wallet.connect()).rejects.toThrow("User rejected");
 *
 * // Track calls in Jest
 * expect(wallet.connect).toHaveBeenCalledTimes(1);
 * ```
 *
 * @module stellarWallet
 */

export * from "./types";
export * from "./adapter";
export * from "./provider";
export * from "./context";
