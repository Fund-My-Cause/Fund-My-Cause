/**
 * Central export for all application types.
 * Domain types are re-exported from @fund-my-cause/types to prevent drift.
 * Frontend-specific types (component props, hooks, contexts) remain local.
 */

// Domain types - re-exported from shared package
export type {} from "@fund-my-cause/types";

// Contract types (frontend-specific)

// Component prop types
export type {} from "./components";

// Utility and hook types
export type { UseWalletReturn } from "./utils";
