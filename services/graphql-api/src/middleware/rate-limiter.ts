import type { GraphQLResolveInfo } from "graphql";
import type { RateLimiterService } from "../services/rate-limiter.js";
import type { Context } from "../types.js";
import { AppError } from "../errors/AppError.js";

export interface RateLimitOptions {
  windowMs?: number;
  maxRequests?: number;
  keyPrefix?: string;
  scope?: "ip" | "user" | "operation";
}

/**
 * Isolated rate-limiting middleware for GraphQL mutations.
 * Evaluates incoming requests against rate limits before passing control
 * to mutation resolvers without requiring a full running Apollo server stack.
 */
export function createRateLimitMiddleware(
  rateLimiter: RateLimiterService,
  options: RateLimitOptions = {},
) {
  const { scope = "ip", keyPrefix = "gql_mutation" } = options;

  return async (
    resolver: (
      parent: unknown,
      args: unknown,
      context: Context,
      info: GraphQLResolveInfo,
    ) => Promise<unknown>,
    parent: unknown,
    args: unknown,
    context: Context,
    info: GraphQLResolveInfo,
  ) => {
    const operationName = info?.fieldName || "mutation";
    const transport = context as Context & {
      req?: { ip?: string };
      ip?: string;
    };
    const ip = transport?.req?.ip || transport?.ip || "127.0.0.1";
    const userAddress = context?.user?.address;

    try {
      if (scope === "user") {
        if (!userAddress) {
          throw new AppError("UNAUTHENTICATED", { code: "UNAUTHENTICATED" });
        }
        await rateLimiter.checkUserLimit(userAddress);
      } else if (scope === "ip") {
        await rateLimiter.checkIpLimit(ip);
      } else {
        const key = `${keyPrefix}:${operationName}:${userAddress || ip}`;
        await rateLimiter.checkRequestLimit(key);
      }
    } catch (error: unknown) {
      if (error instanceof AppError) {
        throw error;
      }
      const retryAfter = (error as { retryAfter?: number }).retryAfter || 60;
      throw new AppError(
        `Rate limit exceeded for mutation '${operationName}'. Retry after ${retryAfter}s`,
        {
          code: "TOO_MANY_REQUESTS",
          details: { retryAfter, operationName },
        },
      );
    }

    return resolver(parent, args, context, info);
  };
}
