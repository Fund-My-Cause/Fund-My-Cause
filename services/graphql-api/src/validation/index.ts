/**
 * Input validation entrypoint for resolvers.
 *
 * Schemas and the shared zod-to-GraphQLError mapping live in
 * ../middleware/validation; this module gives resolvers a single call that
 * throws a uniform BAD_USER_INPUT error on failure.
 */
import type { ZodType } from "zod";
import { parseWithSchema } from "../middleware/validation.js";

export function validateInput<T>(schema: ZodType<T>, input: unknown): T {
  return parseWithSchema(schema, input, "Invalid input");
}
