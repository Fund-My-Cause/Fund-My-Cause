/** The indexer's trace module must re-export the shared implementation unchanged. */
import { describe, it, expect } from "vitest";
import * as shared from "@fund-my-cause/shared-utils";
import * as trace from "./trace";

describe("trace re-exports", () => {
  it("exposes the shared trace helpers by identity", () => {
    expect(trace.TRACE_ID_HEADER).toBe(shared.TRACE_ID_HEADER);
    expect(trace.generateTraceId).toBe(shared.generateTraceId);
    expect(trace.isValidTraceId).toBe(shared.isValidTraceId);
    expect(trace.resolveTraceId).toBe(shared.resolveTraceId);
  });

  it("generates IDs the shared validator accepts", () => {
    expect(trace.isValidTraceId(trace.generateTraceId())).toBe(true);
  });
});
