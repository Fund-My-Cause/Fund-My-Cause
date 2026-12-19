/**
 * Input validation and sanitization utilities for campaign creation.
 *
 * Field-level validators (title, description, goal, deadline, minContribution,
 * feeBps) are delegated to the shared @fund-my-cause/types package so the
 * frontend and backend always apply identical rules.
 *
 * Interface-specific helpers (isValidContractId, validateContractId,
 * sanitizeTitle, sanitizeDescription, validateVideoUrl,
 * validateMaxContribution) remain here.
 */

import {
  validateCampaignTitle,
  validateCampaignDescription,
  validateCampaignGoal,
  validateCampaignDeadline,
  validateMinContribution as sharedValidateMinContribution,
  validateFeeBps as sharedValidateFeeBps,
  validateContractId as sharedValidateContractId,
  validateVideoUrl as sharedValidateVideoUrl,
} from "@fund-my-cause/types";

import { sanitizeText } from "@/lib/sanitize";

// Re-export shared constants for callers that import them from this module.
export {} from "@fund-my-cause/types";

// ---------------------------------------------------------------------------
// Interface-specific helpers (not shared)
// ---------------------------------------------------------------------------

/**
 * Validate that a string is a valid Stellar contract ID.
 * Contract IDs start with 'C', are 56 characters long, and use valid base32 characters.
 */
export function isValidContractId(id: string): boolean {
  return sharedValidateContractId(id) === null;
}

/**
 * Validate a Stellar contract ID.
 * @returns Error message if invalid, null if valid
 */
export function validateContractId(id: string): string | null {
  return sharedValidateContractId(id);
}

/**
 * Validate an optional video URL.
 * @returns Error message if invalid, null if valid
 */
export function validateVideoUrl(videoUrl: string): string | null {
  return sharedValidateVideoUrl(videoUrl);
}

/**
 * Validate maximum contribution per contributor.
 * A value of 0 means no limit. If set, must be >= minContribution.
 * Use case: prevents whale dominance by capping any single contributor's total pledge.
 * @returns Error message if invalid, null if valid
 */

/**
 * Sanitize title by stripping HTML tags (including script/style contents) and trimming.
 */
export function sanitizeTitle(title: string): string {
  return sanitizeText(title).trim();
}

/**
 * Sanitize description by stripping HTML tags (including script/style contents) and trimming.
 */
export function sanitizeDescription(description: string): string {
  return sanitizeText(description).trim();
}

// ---------------------------------------------------------------------------
// Delegated validators (backward-compatible wrappers around shared logic)
// ---------------------------------------------------------------------------

/**
 * Validate and sanitize campaign title.
 * @returns Error message if invalid, null if valid
 */
export function validateTitle(title: string): string | null {
  return validateCampaignTitle(title);
}

/**
 * Validate and sanitize campaign description.
 * @returns Error message if invalid, null if valid
 */
export function validateDescription(description: string): string | null {
  return validateCampaignDescription(description);
}

/**
 * Validate funding goal.
 * @returns Error message if invalid, null if valid
 */
export function validateGoal(goal: string): string | null {
  return validateCampaignGoal(goal);
}

/**
 * Validate deadline.
 * @returns Error message if invalid, null if valid
 */
export function validateDeadline(deadline: string): string | null {
  return validateCampaignDeadline(deadline);
}

/**
 * Validate minimum contribution.
 * @returns Error message if invalid, null if valid
 */
export function validateMinContribution(
  minContribution: string,
  goal: string,
): string | null {
  return sharedValidateMinContribution(minContribution, goal);
}

/**
 * Validate platform fee in basis points.
 * @returns Error message if invalid, null if valid
 */
export function validateFeeBps(feeBps: string): string | null {
  return sharedValidateFeeBps(feeBps);
}

// ---------------------------------------------------------------------------
// Shared zod schema for the campaign creation form
// ---------------------------------------------------------------------------

/**
 * Per-step sub-schemas for the multi-step campaign creation form.
 *
 * Each step validates only the fields it owns so the form can gate navigation
 * between steps. The combined `campaignCreationSchema` validates the whole
 * payload on submit. Field-level rules delegate to the shared
 * @fund-my-cause/types validators so frontend and backend stay in sync.
 */

/** Step 1: basic campaign details. */

/** Step 2: funding parameters. */

/** Step 3: media (optional video URL). */

/** Step 4: review step — no additional fields, just a confirmation gate. */

/** Combined schema for the full campaign creation payload. */

/**
 * Validate a single step's values against its schema.
 * @returns A map of field name -> error message (empty when valid).
 */
