import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildBaseline,
  checkBaseline,
  measurementsFromResults,
} from "../lint-ratchet.mjs";

const limits = { maxLines: 400, maxComplexity: 20 };

test("buildBaseline records only files over a global limit", () => {
  const base = buildBaseline(
    {
      "a.ts": { lines: 10, complexity: 3 },
      "big.ts": { lines: 500, complexity: 4 },
      "branchy.ts": { lines: 50, complexity: 25 },
    },
    limits,
  );
  assert.deepEqual(base.files, {
    "big.ts": { lines: 500, complexity: 20 },
    "branchy.ts": { lines: 400, complexity: 25 },
  });
});

test("a clean codebase passes with an empty baseline", () => {
  const res = checkBaseline(
    { ...limits, files: {} },
    { "a.ts": { lines: 10, complexity: 3 } },
  );
  assert.deepEqual(res, { offenders: [], stale: [] });
});

test("a new file over the line limit is an offender", () => {
  const res = checkBaseline(
    { ...limits, files: {} },
    { "new.ts": { lines: 401, complexity: 1 } },
  );
  assert.equal(res.offenders.length, 1);
  assert.equal(res.offenders[0].file, "new.ts");
});

test("a new function over the complexity limit is an offender", () => {
  const res = checkBaseline(
    { ...limits, files: {} },
    { "new.ts": { lines: 10, complexity: 21 } },
  );
  assert.equal(res.offenders.length, 1);
});

test("a baselined file may not grow past its recorded limits", () => {
  const baseline = {
    ...limits,
    files: { "big.ts": { lines: 500, complexity: 20 } },
  };
  const grew = checkBaseline(baseline, {
    "big.ts": { lines: 501, complexity: 20 },
  });
  assert.equal(grew.offenders.length, 1);
  const same = checkBaseline(baseline, {
    "big.ts": { lines: 500, complexity: 20 },
  });
  assert.deepEqual(same, { offenders: [], stale: [] });
});

test("a baselined file that shrinks is stale so the ratchet tightens", () => {
  const baseline = {
    ...limits,
    files: { "big.ts": { lines: 500, complexity: 20 } },
  };
  const res = checkBaseline(baseline, {
    "big.ts": { lines: 300, complexity: 5 },
  });
  assert.deepEqual(res.offenders, []);
  assert.equal(res.stale.length, 1);
  assert.equal(res.stale[0].file, "big.ts");
});

test("a shrunk file that is still over the global limit tightens to the new value", () => {
  const baseline = {
    ...limits,
    files: { "big.ts": { lines: 500, complexity: 20 } },
  };
  const res = checkBaseline(baseline, {
    "big.ts": { lines: 450, complexity: 20 },
  });
  assert.equal(res.stale.length, 1);
});

test("a baseline entry for a missing file is stale", () => {
  const baseline = {
    ...limits,
    files: { "gone.ts": { lines: 500, complexity: 20 } },
  };
  const res = checkBaseline(baseline, {});
  assert.equal(res.stale.length, 1);
  assert.equal(res.stale[0].file, "gone.ts");
});

test("a file that was baselined only for length does not block complexity up to the global limit", () => {
  const baseline = buildBaseline(
    { "long.ts": { lines: 450, complexity: 1 } },
    limits,
  );
  const res = checkBaseline(baseline, {
    "long.ts": { lines: 450, complexity: 20 },
  });
  assert.deepEqual(res, { offenders: [], stale: [] });
});

test("measurementsFromResults reads ESLint max-lines and complexity messages", () => {
  const root = "/repo";
  const results = [
    {
      filePath: "/repo/apps/interface/src/a.ts",
      messages: [
        {
          ruleId: "max-lines",
          message: "File has too many lines (512). Maximum allowed is 0.",
        },
        {
          ruleId: "complexity",
          message: "Function 'f' has a complexity of 7. Maximum allowed is 0.",
        },
        {
          ruleId: "complexity",
          message: "Function 'g' has a complexity of 9. Maximum allowed is 0.",
        },
        { ruleId: "no-unused-vars", message: "unrelated" },
      ],
    },
    { filePath: "/repo/apps/interface/src/b.tsx", messages: [] },
    { filePath: "/repo/apps/interface/src/notes.md", messages: [] },
  ];
  assert.deepEqual(measurementsFromResults(results, root), {
    "apps/interface/src/a.ts": { lines: 512, complexity: 9 },
    "apps/interface/src/b.tsx": { lines: 0, complexity: 0 },
  });
});
