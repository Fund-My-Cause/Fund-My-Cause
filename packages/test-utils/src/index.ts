/**
 * Shared test helpers for the Fund-My-Cause workspaces.
 *
 * - `renderWithProviders`: render a tree inside an explicit list of providers.
 * - `createMockRouter`: a `next/navigation` router double.
 * - `createMockWallet`: a `useWallet()` return-value double.
 *
 * Mock functions are created with the test runner's own `fn()` (Jest or
 * Vitest, whichever global is present), so this package works in both.
 */
import * as React from "react";
import {
  render,
  type RenderOptions,
  type RenderResult,
} from "@testing-library/react";

export type ProviderComponent = React.ComponentType<{
  children?: React.ReactNode;
}>;

export interface RenderWithProvidersOptions extends Omit<
  RenderOptions,
  "wrapper"
> {
  /** Providers applied outermost-first around the rendered element. */
  providers?: ProviderComponent[];
}

/** Compose providers so the first entry is the outermost wrapper. */
export function composeProviders(
  providers: ProviderComponent[],
): ProviderComponent {
  const Composed = ({ children }: { children?: React.ReactNode }) =>
    providers.reduceRight<React.ReactNode>(
      (acc, Provider) => React.createElement(Provider, null, acc),
      children,
    ) as React.ReactElement;
  return Composed;
}

export function renderWithProviders(
  ui: React.ReactElement,
  { providers = [], ...options }: RenderWithProvidersOptions = {},
): RenderResult {
  return render(ui, { wrapper: composeProviders(providers), ...options });
}

type MockFn = (...args: unknown[]) => unknown;

/** Create a mock function with whichever test runner is active. */
export function createMockFn(): MockFn {
  const g = globalThis as {
    jest?: { fn: () => MockFn };
    vi?: { fn: () => MockFn };
  };
  const runner = g.jest ?? g.vi;
  if (!runner) {
    throw new Error(
      "createMockFn needs the Jest or Vitest global to be defined",
    );
  }
  return runner.fn();
}

export interface MockRouter {
  push: MockFn;
  replace: MockFn;
  back: MockFn;
  forward: MockFn;
  refresh: MockFn;
  prefetch: MockFn;
}

export function createMockRouter(
  overrides: Partial<MockRouter> = {},
): MockRouter {
  return {
    push: createMockFn(),
    replace: createMockFn(),
    back: createMockFn(),
    forward: createMockFn(),
    refresh: createMockFn(),
    prefetch: createMockFn(),
    ...overrides,
  };
}

export interface MockWallet {
  address: string | null;
  isSigning: boolean;
  connect: MockFn;
  disconnect: MockFn;
  signTx: MockFn;
}

export function createMockWallet(
  overrides: Partial<MockWallet> = {},
): MockWallet {
  return {
    address: null,
    isSigning: false,
    connect: createMockFn(),
    disconnect: createMockFn(),
    signTx: createMockFn(),
    ...overrides,
  };
}
