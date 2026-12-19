export type {
  Campaign,
  FAQ,
  TeamMember,
  TrustSignalData,
} from "@fund-my-cause/types";

/**
 * Optional image presentation hints used by `next/image` rendering of campaign
 * cards and lists. These are additive and do not change the public `Campaign`
 * shape from `@fund-my-cause/types`.
 */

/**
 * Campaign augmented with optional image hints for optimized rendering.
 * Falls back to the base `Campaign` type when hints are absent.
 */
