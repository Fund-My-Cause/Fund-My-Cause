/**
 * Input validation and sanitization utilities for campaign creation.
 */

import { AppError } from "@fund-my-cause/shared-utils";

const MAX_TITLE_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 1000;
const MAX_GOAL = BigInt(9223372036854775807) / BigInt(10); // i128::MAX / 10
const MIN_DEADLINE_HOURS = 1;
const MAX_DEADLINE_YEARS = 1;
// Must stay in sync with DONATION_MIN_XLM in index.ts (kept local to avoid a
// circular import, matching this file's existing self-contained constants).
const MIN_DONATION_XLM = 1;

/**
 * Validate that a string is a valid Stellar contract ID.
 * Contract IDs start with 'C', are 56 characters long, and use valid base32 characters.
 * @returns Error message if invalid, null if valid
 */
export function isValidContractId(id: string): boolean {
  if (!id || typeof id !== "string") {
    return false;
  }
  // Must start with 'C' and be exactly 56 characters
  if (!id.startsWith("C") || id.length !== 56) {
    return false;
  }
  // Must contain only valid base32 characters (A-Z, 2-7)
  const base32Regex = /^C[A-Z2-7]{55}$/;
  return base32Regex.test(id);
}

/**
 * Strip HTML tags from a string.
 */
export function stripHtmlTags(text: string): string {
  return text.replace(/<[^>]*>/g, "");
}

/**
 * Validate and sanitize campaign title.
 * @returns Error message if invalid, null if valid
 */
export function validateTitle(title: string): string | null {
  if (!title || !title.trim()) {
    return "Title is required.";
  }
  const sanitized = stripHtmlTags(title);
  if (sanitized.length > MAX_TITLE_LENGTH) {
    return `Title must be ${MAX_TITLE_LENGTH} characters or less.`;
  }
  return null;
}

/**
 * Validate and sanitize campaign description.
 * @returns Error message if invalid, null if valid
 */
export function validateDescription(description: string): string | null {
  if (!description || !description.trim()) {
    return "Description is required.";
  }
  const sanitized = stripHtmlTags(description);
  if (sanitized.length > MAX_DESCRIPTION_LENGTH) {
    return `Description must be ${MAX_DESCRIPTION_LENGTH} characters or less.`;
  }
  return null;
}

/**
 * Validate funding goal.
 * @returns Error message if invalid, null if valid
 */
export function validateGoal(goal: string): string | null {
  if (!goal || goal.trim() === "") {
    return "Goal is required.";
  }
  const num = Number(goal);
  if (isNaN(num) || num <= 0) {
    return "Goal must be a positive number.";
  }
  const bigGoal = BigInt(Math.floor(num * 10_000_000)); // Convert to stroops
  if (bigGoal > MAX_GOAL) {
    return "Goal exceeds maximum allowed value.";
  }
  return null;
}

export function validateContractId(id: string): string | null {
  if (!id || !id.trim()) {
    return "Contract ID is required.";
  }
  if (!isValidContractId(id.trim())) {
    return "Contract ID is invalid.";
  }
  return null;
}

export function validateVideoUrl(videoUrl: string): string | null {
  if (!videoUrl || !videoUrl.trim()) {
    return null;
  }

  const trimmed = videoUrl.trim();
  if (!/^https:\/\//i.test(trimmed)) {
    return "Enter a valid URL starting with https://";
  }

  try {
    if (typeof URL !== "undefined") {
      new URL(trimmed);
    }
    return null;
  } catch {
    return "Enter a valid URL.";
  }
}

/**
 * Validate deadline.
 * @returns Error message if invalid, null if valid
 */
export function validateDeadline(deadline: string): string | null {
  if (!deadline) {
    return "Deadline is required.";
  }
  const deadlineDate = new Date(deadline);
  const now = new Date();
  const diffMs = deadlineDate.getTime() - now.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);
  const diffYears = diffHours / (24 * 365);

  // An unparseable date yields NaN, and NaN comparisons are all false, so it
  // would otherwise slip past both range checks. Treat it as not in the future.
  if (Number.isNaN(diffHours) || diffHours < MIN_DEADLINE_HOURS) {
    return `Deadline must be at least ${MIN_DEADLINE_HOURS} hour in the future.`;
  }
  if (diffYears > MAX_DEADLINE_YEARS) {
    return `Deadline cannot be more than ${MAX_DEADLINE_YEARS} year in the future.`;
  }
  return null;
}

/**
 * Validate minimum contribution.
 * @returns Error message if invalid, null if valid
 */
export function validateMinContribution(
  minContribution: string,
  goal: string,
): string | null {
  if (!minContribution || minContribution.trim() === "") {
    return "Minimum contribution is required.";
  }
  const num = Number(minContribution);
  if (isNaN(num) || num < 1) {
    return "Minimum contribution must be at least 1.";
  }
  const goalNum = Number(goal);
  if (num > goalNum) {
    return "Minimum contribution cannot exceed goal.";
  }
  return null;
}

/**
 * Validate maximum contribution per contributor.
 * A value of 0 means no limit. If set, must be >= minContribution.
 * Use case: prevents whale dominance by capping any single contributor's total pledge.
 * @returns Error message if invalid, null if valid
 */
export function validateMaxContribution(
  maxContribution: string,
  minContribution: string,
): string | null {
  if (
    !maxContribution ||
    maxContribution.trim() === "" ||
    maxContribution === "0"
  ) {
    return null; // 0 = no limit, optional field
  }
  const num = Number(maxContribution);
  if (isNaN(num) || num < 0) {
    return "Maximum contribution must be a non-negative number.";
  }
  const minNum = Number(minContribution);
  if (!isNaN(minNum) && minNum > 0 && num < minNum) {
    return "Maximum contribution cannot be less than minimum contribution.";
  }
  return null;
}

/**
 * Validate platform fee in basis points.
 * @returns Error message if invalid, null if valid
 */
export function validateFeeBps(feeBps: string): string | null {
  if (!feeBps || feeBps.trim() === "") {
    return null; // Optional field
  }
  const num = Number(feeBps);
  if (isNaN(num) || num < 0 || num > 10000) {
    return "Fee must be between 0 and 10000 basis points.";
  }
  return null;
}

/** Shape accepted by validateCampaignInput — all fields as raw strings. */
export interface CampaignInputToValidate {
  title: string;
  description: string;
  goal: string;
  deadline: string;
  minContribution: string;
}

/**
 * Uniform error shape returned by every schema/validator.
 * `fieldErrors` maps a field name to a human-readable message; `formErrors`
 * holds errors that are not tied to a specific field.
 */
export interface ValidationErrorResult {
  success: false;
  fieldErrors: Record<string, string>;
  formErrors: string[];
}

export interface ValidationSuccessResult<T> {
  success: true;
  data: T;
}

export type ValidationResult<T> =
  | ValidationSuccessResult<T>
  | ValidationErrorResult;

/**
 * Minimal, dependency-free schema contract. A schema is a callable that
 * validates unknown input and returns a uniform {@link ValidationResult}.
 * This mirrors the ergonomics of zod's `safeParse` / Joi's `validate` so the
 * same schema objects can be consumed by the GraphQL API and the frontend.
 */
export interface ValidationSchema<T> {
  parse(input: unknown): ValidationResult<T>;
  /** Throws a {@link ValidationError} when input is invalid. */
  validate(input: unknown): T;
}

/** Error thrown by {@link ValidationSchema.validate} on invalid input. */
export class ValidationError extends AppError {
  readonly fieldErrors: Record<string, string>;
  readonly formErrors: string[];

  constructor(result: ValidationErrorResult) {
    const summary = Object.values(result.fieldErrors).join("; ");
    super(
      "VALIDATION_ERROR",
      summary || result.formErrors.join("; ") || "Validation failed.",
      {
        severity: "warn",
        context: {
          fieldErrors: result.fieldErrors,
          formErrors: result.formErrors,
        },
      },
    );
    this.name = "ValidationError";
    this.fieldErrors = result.fieldErrors;
    this.formErrors = result.formErrors;
  }
}

function success<T>(data: T): ValidationSuccessResult<T> {
  return { success: true, data };
}

function failure(
  fieldErrors: Record<string, string>,
  formErrors: string[] = [],
): ValidationErrorResult {
  return { success: false, fieldErrors, formErrors };
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function asRecord(input: unknown): Record<string, unknown> {
  return input && typeof input === "object"
    ? (input as Record<string, unknown>)
    : {};
}

/**
 * Build a schema for a single string field validated by a field validator.
 * The validator returns an error message or null.
 */
export function stringFieldSchema(
  fieldName: string,
  validator: (value: string) => string | null,
): ValidationSchema<string> {
  const run = (input: unknown): ValidationResult<string> => {
    const value = asString(input);
    const error = validator(value);
    return error ? failure({ [fieldName]: error }) : success(value);
  };
  return {
    parse: run,
    validate(input: unknown): string {
      const result = run(input);
      if (!result.success) throw new ValidationError(result);
      return result.data;
    },
  };
}

/**
 * Build a schema for an object whose fields are each validated by a
 * per-field schema. Field-level errors are collected into `fieldErrors`.
 */
export function objectSchema<T extends object>(shape: {
  [K in keyof T]: ValidationSchema<T[K]>;
}): ValidationSchema<T> {
  const run = (input: unknown): ValidationResult<T> => {
    const record = asRecord(input);
    const fieldErrors: Record<string, string> = {};
    const data = {} as T;
    for (const key of Object.keys(shape) as Array<keyof T>) {
      const fieldResult = shape[key].parse(record[key as string]);
      if (fieldResult.success) {
        data[key] = fieldResult.data;
      } else {
        const message =
          fieldResult.fieldErrors[String(key)] ??
          fieldResult.formErrors[0] ??
          "Invalid value.";
        fieldErrors[String(key)] = message;
      }
    }
    return Object.keys(fieldErrors).length > 0
      ? failure(fieldErrors)
      : success(data);
  };
  return {
    parse: run,
    validate(input: unknown): T {
      const result = run(input);
      if (!result.success) throw new ValidationError(result);
      return result.data;
    },
  };
}

/** Schema for a campaign title. */
export const campaignTitleSchema = stringFieldSchema("title", validateTitle);

/** Schema for a campaign description. */
export const campaignDescriptionSchema = stringFieldSchema(
  "description",
  validateDescription,
);

/** Schema for a campaign funding goal. */
export const campaignGoalSchema = stringFieldSchema("goal", validateGoal);

/** Schema for a campaign deadline. */
export const campaignDeadlineSchema = stringFieldSchema(
  "deadline",
  validateDeadline,
);

/** Schema for a donation amount expressed in whole XLM. */
export const donationAmountSchema = stringFieldSchema(
  "amount",
  validateDonationAmount,
);

/**
 * Schema for a full campaign-creation input. Cross-field rules (e.g. minimum
 * contribution must not exceed the goal) are applied after field validation.
 */
export const campaignInputSchema: ValidationSchema<CampaignInputToValidate> =
  (() => {
    const base = objectSchema<CampaignInputToValidate>({
      title: campaignTitleSchema,
      description: campaignDescriptionSchema,
      goal: campaignGoalSchema,
      deadline: campaignDeadlineSchema,
      minContribution: stringFieldSchema("minContribution", (value) =>
        validateMinContribution(value, ""),
      ),
    });

    const run = (input: unknown): ValidationResult<CampaignInputToValidate> => {
      const record = asRecord(input);
      const fieldErrors: Record<string, string> = {};

      // Validate each field independently, then apply cross-field rules.
      const titleError = validateTitle(asString(record.title));
      if (titleError) fieldErrors.title = titleError;

      const descriptionError = validateDescription(
        asString(record.description),
      );
      if (descriptionError) fieldErrors.description = descriptionError;

      const goalError = validateGoal(asString(record.goal));
      if (goalError) fieldErrors.goal = goalError;

      const deadlineError = validateDeadline(asString(record.deadline));
      if (deadlineError) fieldErrors.deadline = deadlineError;

      const minContributionError = validateMinContribution(
        asString(record.minContribution),
        asString(record.goal),
      );
      if (minContributionError)
        fieldErrors.minContribution = minContributionError;

      if (Object.keys(fieldErrors).length > 0) {
        return failure(fieldErrors);
      }

      return success({
        title: asString(record.title),
        description: asString(record.description),
        goal: asString(record.goal),
        deadline: asString(record.deadline),
        minContribution: asString(record.minContribution),
      });
    };

    // Keep `base` referenced so the field schemas stay the single source of
    // truth for individual validators; `run` adds cross-field checks.
    void base;

    return {
      parse: run,
      validate(input: unknown): CampaignInputToValidate {
        const result = run(input);
        if (!result.success) throw new ValidationError(result);
        return result.data;
      },
    };
  })();

/**
 * Validate a full campaign-creation input in one call.
 *
 * Runs the individual field validators (title, description, goal, deadline,
 * minContribution) and collects their errors into a single field-name →
 * message map. An empty object means the input is valid.
 */
export function validateCampaignInput(
  input: CampaignInputToValidate,
): Record<string, string> {
  const errors: Record<string, string> = {};

  const titleError = validateTitle(input.title);
  if (titleError) errors.title = titleError;

  const descriptionError = validateDescription(input.description);
  if (descriptionError) errors.description = descriptionError;

  const goalError = validateGoal(input.goal);
  if (goalError) errors.goal = goalError;

  const deadlineError = validateDeadline(input.deadline);
  if (deadlineError) errors.deadline = deadlineError;

  const minContributionError = validateMinContribution(
    input.minContribution,
    input.goal,
  );
  if (minContributionError) errors.minContribution = minContributionError;

  return errors;
}

/**
 * Validate a donation/contribution amount, expressed in whole XLM.
 * @returns Error message if invalid, null if valid
 */
export function validateDonationAmount(amountXlm: string): string | null {
  if (!amountXlm || amountXlm.trim() === "") {
    return "Donation amount is required.";
  }
  const num = Number(amountXlm);
  if (isNaN(num) || num <= 0) {
    return "Donation amount must be a positive number.";
  }
  if (num < MIN_DONATION_XLM) {
    return `Donation amount must be at least ${MIN_DONATION_XLM} XLM.`;
  }
  return null;
}

/**
 * Sanitize title by stripping HTML tags and trimming.
 */
export function sanitizeTitle(title: string): string {
  return stripHtmlTags(title).trim();
}

/**
 * Sanitize description by stripping HTML tags and trimming.
 */
export function sanitizeDescription(description: string): string {
  return stripHtmlTags(description).trim();
}
