#!/usr/bin/env node
/**
 * Prohibits skipped Playwright tests that have no issue reference (#1925).
 *
 * Any `test.skip`, `test.fixme`, `describe.skip` or `.skip()`/`.fixme()` call
 * in `e2e/**\/*.spec.ts` must carry an issue reference (`#<number>`) in a
 * comment on the same line or within the two lines above it. Skips without a
 * tracked issue are how broken tests silently rot, so they fail the lint.
 *
 * Usage: node scripts/check-e2e-skips.mjs [rootDir]
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SKIP_CALL =
  /\b(?:test|describe)\.(?:skip|fixme)\b|\btest\.(?:skip|fixme)\s*\(/;
const ISSUE_REF = /#\d+/;
const LOOKBACK_LINES = 2;

/**
 * Returns the violations in one spec file's source.
 * @param {string} source
 * @returns {{ line: number, text: string }[]}
 */
export function findUnreferencedSkips(source) {
  const lines = source.split("\n");
  const violations = [];

  lines.forEach((text, index) => {
    // Ignore matches that only appear inside comments.
    const code = text.replace(/\/\/.*$/, "").replace(/\/\*.*?\*\//g, "");
    if (!SKIP_CALL.test(code)) return;

    const window = lines.slice(Math.max(0, index - LOOKBACK_LINES), index + 1);
    const hasReference = window.some((l) => {
      const commentIdx = l.indexOf("//");
      const blockIdx = l.indexOf("/*");
      const comment =
        commentIdx >= 0
          ? l.slice(commentIdx)
          : blockIdx >= 0
            ? l.slice(blockIdx)
            : "";
      return ISSUE_REF.test(comment);
    });

    if (!hasReference) {
      violations.push({ line: index + 1, text: text.trim() });
    }
  });

  return violations;
}

/** Recursively collects `*.spec.ts` files under a directory. */
function collectSpecs(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...collectSpecs(full));
    } else if (entry.endsWith(".spec.ts")) {
      files.push(full);
    }
  }
  return files;
}

function main() {
  const root = resolve(
    process.argv[2] ?? join(fileURLToPath(import.meta.url), "../.."),
  );
  const e2eDir = join(root, "e2e");
  let failures = 0;

  for (const file of collectSpecs(e2eDir)) {
    for (const v of findUnreferencedSkips(readFileSync(file, "utf8"))) {
      failures += 1;
      console.error(
        `${relative(root, file)}:${v.line}: skip/fixme without an issue reference (#NNNN): ${v.text}`,
      );
    }
  }

  if (failures > 0) {
    console.error(`\n${failures} skip(s) without an issue reference.`);
    process.exit(1);
  }
  console.log("No unreferenced e2e skips.");
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  main();
}
