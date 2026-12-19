/**
 * The domain modules below are declaration-only: they export TypeScript types
 * and no runtime values. Importing each one keeps them in the coverage report
 * (an unloaded file would read as 0%) and guards against a module that stops
 * compiling.
 */
import { describe, it, expect } from "vitest";
import * as api from "../api";
import * as campaign from "../campaign";
import * as comment from "../comment";
import * as contract from "../contract";
import * as indexer from "../indexer";
import * as milestone from "../milestone";

describe("type-only domain modules", () => {
  it.each([
    ["api", api],
    ["campaign", campaign],
    ["comment", comment],
    ["contract", contract],
    ["indexer", indexer],
    ["milestone", milestone],
  ])("%s loads as a module", (_name, mod) => {
    expect(typeof mod).toBe("object");
  });
});
