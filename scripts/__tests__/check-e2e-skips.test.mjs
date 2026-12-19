import { test } from "node:test";
import assert from "node:assert/strict";
import { findUnreferencedSkips } from "../check-e2e-skips.mjs";

test("flags test.skip without an issue reference", () => {
  const source = `test("a", async () => {\n  test.skip(true, "no reason");\n});\n`;
  assert.deepEqual(findUnreferencedSkips(source), [
    { line: 2, text: 'test.skip(true, "no reason");' },
  ]);
});

test("allows a skip with an issue reference on the same line", () => {
  const source = `test.skip(true, "flaky"); // tracked in #1925\n`;
  assert.deepEqual(findUnreferencedSkips(source), []);
});

test("allows a skip with an issue reference in a comment just above", () => {
  const source = [
    "// Known broken in CI, see #1234",
    'test.skip(cond, "reason");',
    "",
  ].join("\n");
  assert.deepEqual(findUnreferencedSkips(source), []);
});

test("flags test.fixme and describe.skip without a reference", () => {
  const source = [
    'test.fixme("later", async () => {});',
    'test.describe.skip("group", () => {});',
  ].join("\n");
  assert.equal(findUnreferencedSkips(source).length, 2);
});

test("ignores skip text that only appears in comments", () => {
  const source = `// we used to call test.skip here\nconst x = 1;\n`;
  assert.deepEqual(findUnreferencedSkips(source), []);
});

test("does not treat a reference far above the skip as covering it", () => {
  const source = [
    "// see #999",
    "const a = 1;",
    "const b = 2;",
    'test.skip(true, "x");',
  ].join("\n");
  assert.equal(findUnreferencedSkips(source).length, 1);
});
