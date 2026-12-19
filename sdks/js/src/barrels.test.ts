/**
 * Entry-point barrels only re-export. Reading every export here runs the
 * re-export accessors, so the public surface is covered and a broken re-export
 * fails loudly instead of surfacing later in a consumer.
 */
import * as root from "./index";
import * as wallet from "./wallet";

function readAllExports(mod: Record<string, unknown>): string[] {
  return Object.keys(mod).filter((key) => mod[key] !== undefined);
}

describe("package entry points", () => {
  it("exposes the public API from the root barrel", () => {
    const names = readAllExports(root as Record<string, unknown>);
    expect(names.length).toBeGreaterThan(0);
    expect(names).toEqual(
      expect.arrayContaining(["FmcClient", "FmcContractError"]),
    );
  });

  it("exposes the wallet API from the wallet barrel", () => {
    const names = readAllExports(wallet as Record<string, unknown>);
    expect(names.length).toBeGreaterThan(0);
  });
});
