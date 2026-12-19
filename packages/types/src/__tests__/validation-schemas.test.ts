import { describe, it, expect } from "vitest";
import {
  ValidationError,
  stringFieldSchema,
  objectSchema,
  campaignTitleSchema,
  campaignDescriptionSchema,
  campaignGoalSchema,
  campaignDeadlineSchema,
  campaignInputSchema,
  donationAmountSchema,
  validateCampaignInput,
  validateDonationAmount,
  validateTitle,
  validateDescription,
  validateGoal,
  validateDeadline,
  validateMinContribution,
  sanitizeTitle,
  sanitizeDescription,
  type CampaignInputToValidate,
} from "../validation";

const future = (hours: number) =>
  new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();

const validInput = (): CampaignInputToValidate => ({
  title: "Clean water for Riverside",
  description: "We are raising funds to build a well for the village.",
  goal: "1000",
  deadline: future(24 * 30),
  minContribution: "1",
});

describe("ValidationError", () => {
  it("summarises field errors into the message and exposes them", () => {
    const err = new ValidationError({
      success: false,
      fieldErrors: {
        title: "Title is required.",
        goal: "Goal must be positive.",
      },
      formErrors: [],
    });

    expect(err.name).toBe("ValidationError");
    expect(err.message).toBe("Title is required.; Goal must be positive.");
    expect(err.fieldErrors).toEqual({
      title: "Title is required.",
      goal: "Goal must be positive.",
    });
    expect(err.formErrors).toEqual([]);
  });

  it("falls back to form errors, then to a generic message", () => {
    const formOnly = new ValidationError({
      success: false,
      fieldErrors: {},
      formErrors: ["Form-level problem."],
    });
    expect(formOnly.message).toBe("Form-level problem.");

    const empty = new ValidationError({
      success: false,
      fieldErrors: {},
      formErrors: [],
    });
    expect(empty.message).toBe("Validation failed.");
  });
});

describe("stringFieldSchema", () => {
  const schema = stringFieldSchema("name", (value) =>
    value.length < 3 ? "Name is too short." : null,
  );

  it("parse returns a success result for a valid value", () => {
    expect(schema.parse("Ada")).toEqual({ success: true, data: "Ada" });
  });

  it("parse returns a field error keyed by the field name", () => {
    expect(schema.parse("Al")).toEqual({
      success: false,
      fieldErrors: { name: "Name is too short." },
      formErrors: [],
    });
  });

  it("coerces null, undefined and non-strings before validating", () => {
    expect(schema.parse(undefined)).toMatchObject({ success: false });
    expect(schema.parse(12345)).toEqual({ success: true, data: "12345" });
  });

  it("validate returns the value or throws a ValidationError", () => {
    expect(schema.validate("Grace")).toBe("Grace");
    expect(() => schema.validate("x")).toThrow(ValidationError);
  });
});

describe("objectSchema", () => {
  const schema = objectSchema<{ first: string; last: string }>({
    first: stringFieldSchema("first", (v) => (v ? null : "First is required.")),
    last: stringFieldSchema("last", (v) => (v ? null : "Last is required.")),
  });

  it("returns the typed object when every field is valid", () => {
    expect(schema.parse({ first: "Ada", last: "Lovelace" })).toEqual({
      success: true,
      data: { first: "Ada", last: "Lovelace" },
    });
  });

  it("collects one error per failing field", () => {
    const result = schema.parse({ first: "" });
    expect(result).toEqual({
      success: false,
      fieldErrors: { first: "First is required.", last: "Last is required." },
      formErrors: [],
    });
  });

  it("treats a non-object input as empty", () => {
    const result = schema.parse("not-an-object");
    expect(result.success).toBe(false);
  });

  it("validate throws ValidationError on failure and returns data on success", () => {
    expect(() => schema.validate({ first: "A", last: "" })).toThrow(
      ValidationError,
    );
    expect(schema.validate({ first: "A", last: "B" })).toEqual({
      first: "A",
      last: "B",
    });
  });
});

describe("single-field campaign schemas", () => {
  it("campaignTitleSchema mirrors validateTitle", () => {
    expect(campaignTitleSchema.parse("")).toEqual({
      success: false,
      fieldErrors: { title: validateTitle("") },
      formErrors: [],
    });
    expect(campaignTitleSchema.parse("Good title")).toEqual({
      success: true,
      data: "Good title",
    });
  });

  it("campaignDescriptionSchema mirrors validateDescription", () => {
    const bad = campaignDescriptionSchema.parse("");
    expect(bad.success).toBe(false);
    expect(bad.success ? undefined : bad.fieldErrors.description).toBe(
      validateDescription(""),
    );
  });

  it("campaignGoalSchema mirrors validateGoal", () => {
    const bad = campaignGoalSchema.parse("-5");
    expect(bad.success).toBe(false);
    expect(bad.success ? undefined : bad.fieldErrors.goal).toBe(
      validateGoal("-5"),
    );
  });

  it("campaignDeadlineSchema accepts a far-future date and rejects a past one", () => {
    expect(campaignDeadlineSchema.parse(future(24 * 30)).success).toBe(true);
    const past = campaignDeadlineSchema.parse("2000-01-01T00:00:00.000Z");
    expect(past.success).toBe(false);
  });
});

describe("campaignInputSchema", () => {
  it("accepts a fully valid campaign input", () => {
    const input = validInput();
    const result = campaignInputSchema.parse(input);
    expect(result).toEqual({ success: true, data: input });
  });

  it("reports every invalid field at once", () => {
    const result = campaignInputSchema.parse({ title: "", goal: "-1" });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(Object.keys(result.fieldErrors)).toEqual(
      expect.arrayContaining(["title", "goal"]),
    );
    expect(result.fieldErrors.title).toBe(validateTitle(""));
    expect(result.fieldErrors.goal).toBe(validateGoal("-1"));
  });

  it("applies the cross-field minimum-contribution rule", () => {
    const input = { ...validInput(), goal: "10", minContribution: "100" };
    const result = campaignInputSchema.parse(input);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.fieldErrors.minContribution).toBe(
      validateMinContribution("100", "10"),
    );
  });

  it("validate throws ValidationError for invalid input", () => {
    expect(() => campaignInputSchema.validate({})).toThrow(ValidationError);
  });

  it("validate returns normalised fields for valid input", () => {
    const input = validInput();
    expect(campaignInputSchema.validate(input)).toEqual(input);
  });
});

describe("validateCampaignInput", () => {
  it("returns an empty map for a valid input", () => {
    expect(validateCampaignInput(validInput())).toEqual({});
  });

  it("maps each failing field to its validator message", () => {
    const errors = validateCampaignInput({
      ...validInput(),
      title: "",
      deadline: "2000-01-01T00:00:00.000Z",
    });
    expect(errors.title).toBe(validateTitle(""));
    expect(errors.deadline).toBe(validateDeadline("2000-01-01T00:00:00.000Z"));
  });
});

describe("donationAmountSchema and validateDonationAmount", () => {
  it("rejects a blank amount as required", () => {
    expect(validateDonationAmount("   ")).toBe("Donation amount is required.");
  });

  it("rejects non-numeric and non-positive amounts", () => {
    expect(validateDonationAmount("abc")).toBe(
      "Donation amount must be a positive number.",
    );
    expect(validateDonationAmount("0")).toBe(
      "Donation amount must be a positive number.",
    );
  });

  it("rejects amounts below the minimum and accepts valid ones", () => {
    const tiny = validateDonationAmount("0.0000001");
    expect(tiny).toMatch(/at least/);
    expect(validateDonationAmount("5")).toBeNull();
  });

  it("donationAmountSchema wraps the same rules as a field schema", () => {
    const bad = donationAmountSchema.parse("abc");
    expect(bad.success).toBe(false);
    expect(bad.success ? undefined : bad.fieldErrors.amount).toBe(
      validateDonationAmount("abc"),
    );
    expect(donationAmountSchema.parse("5")).toEqual({
      success: true,
      data: "5",
    });
  });
});

describe("sanitizers", () => {
  it("sanitizeTitle strips markup and trims whitespace", () => {
    expect(sanitizeTitle("  <b>Bold</b> title  ")).toBe("Bold title");
  });

  it("sanitizeDescription strips markup and trims whitespace", () => {
    expect(sanitizeDescription("\n<script>x</script>Body\n")).toBe("xBody");
  });
});
