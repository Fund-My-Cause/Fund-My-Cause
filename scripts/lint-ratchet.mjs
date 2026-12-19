#!/usr/bin/env node
// Ratchet for ESLint `max-lines` and `complexity` (issue #1952).
//
// The thresholds and the baseline of existing offenders live in
// eslint-ratchet.json. eslint.config.mjs gives each baselined file a limit equal
// to its current size and complexity, so existing offenders cannot grow and any
// new file over the limits fails `npm run lint`.
//
//   node scripts/lint-ratchet.mjs            check (fails on growth or a stale baseline)
//   node scripts/lint-ratchet.mjs --update  rewrite eslint-ratchet.json from the current code
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
export const BASELINE_PATH = resolve(ROOT, "eslint-ratchet.json");
// Must match the `lint` script in package.json.
export const SCOPE_DIRS = [
  "apps/interface/src",
  "apps/components-lib/src",
  "packages/types/src",
];

export function readBaseline(path = BASELINE_PATH) {
  return JSON.parse(readFileSync(path, "utf8"));
}

/**
 * Build a new baseline from measurements of every in-scope file.
 * Only files that currently exceed a global limit get an entry. Each entry
 * records the file's limit as max(current value, global threshold), so a
 * recorded limit is never tighter than the global threshold.
 * measurements: { [relativePath]: { lines, complexity } }
 */
export function buildBaseline(measurements, { maxLines, maxComplexity }) {
  const files = {};
  for (const file of Object.keys(measurements).sort()) {
    const { lines, complexity } = measurements[file];
    if (lines > maxLines || complexity > maxComplexity) {
      files[file] = {
        lines: Math.max(lines, maxLines),
        complexity: Math.max(complexity, maxComplexity),
      };
    }
  }
  return { maxLines, maxComplexity, files };
}

/**
 * Compare measurements against the committed baseline.
 *  - offenders: a file is over its effective limit (its entry, or the global threshold if none)
 *  - stale: an entry allows more than the file now needs (run --update to tighten),
 *    or the file no longer exists in scope
 */
export function checkBaseline(baseline, measurements) {
  const offenders = [];
  const stale = [];
  const { maxLines, maxComplexity, files: recorded } = baseline;

  for (const file of Object.keys(measurements).sort()) {
    const { lines, complexity } = measurements[file];
    const limit = recorded[file] ?? {
      lines: maxLines,
      complexity: maxComplexity,
    };
    if (lines > limit.lines || complexity > limit.complexity) {
      offenders.push({
        file,
        reason: `${lines} lines (limit ${limit.lines}), complexity ${complexity} (limit ${limit.complexity})`,
      });
    }
  }

  for (const [file, limit] of Object.entries(recorded)) {
    const m = measurements[file];
    if (!m) {
      stale.push({ file, reason: "no longer exists or is out of scope" });
      continue;
    }
    const needLines = Math.max(m.lines, maxLines);
    const needComplexity = Math.max(m.complexity, maxComplexity);
    if (limit.lines > needLines || limit.complexity > needComplexity) {
      stale.push({
        file,
        reason: `can tighten: ${m.lines} lines (limit ${limit.lines}), complexity ${m.complexity} (limit ${limit.complexity})`,
      });
    }
  }

  return { offenders, stale };
}

/**
 * Parse ESLint results (from ESLint#lintFiles) into { file: { lines, complexity } }.
 * Expects the results to come from a run with max-lines and complexity set to 0,
 * so every file and function reports its real value in the message text.
 */
export function measurementsFromResults(results, root = ROOT) {
  const out = {};
  for (const result of results) {
    if (!/\.(ts|tsx)$/.test(result.filePath)) continue;
    const file = result.filePath
      .slice(root.length + 1)
      .split("\\")
      .join("/");
    let lines = 0;
    let complexity = 0;
    for (const msg of result.messages) {
      if (msg.ruleId === "max-lines") {
        const m = /\((\d+)\)/.exec(msg.message);
        if (m) lines = Math.max(lines, Number(m[1]));
      } else if (msg.ruleId === "complexity") {
        const m = /complexity of (\d+)/.exec(msg.message);
        if (m) complexity = Math.max(complexity, Number(m[1]));
      }
    }
    out[file] = { lines, complexity };
  }
  return out;
}

/** Run ESLint over the scope with limits of 0 to read the real values. */
export async function measure(root = ROOT, scopeDirs = SCOPE_DIRS) {
  const { ESLint } = await import("eslint");
  const eslint = new ESLint({
    cwd: root,
    overrideConfig: {
      rules: { "max-lines": ["error", 0], complexity: ["error", 0] },
    },
  });
  const results = await eslint.lintFiles(scopeDirs);
  return measurementsFromResults(results, root);
}

async function main() {
  const update = process.argv.includes("--update");
  const current = readBaseline();
  const measurements = await measure();
  const thresholds = {
    maxLines: current.maxLines,
    maxComplexity: current.maxComplexity,
  };

  if (update) {
    const next = buildBaseline(measurements, thresholds);
    writeFileSync(BASELINE_PATH, JSON.stringify(next, null, 2) + "\n");
    console.log(
      `lint-ratchet: wrote ${Object.keys(next.files).length} baselined file(s) to eslint-ratchet.json`,
    );
    return;
  }

  const { offenders, stale } = checkBaseline(current, measurements);
  if (offenders.length === 0 && stale.length === 0) {
    console.log(
      `lint-ratchet: clean (${Object.keys(current.files).length} baselined, ${Object.keys(measurements).length} files scanned)`,
    );
    return;
  }
  for (const o of offenders) console.error(`  OFFENDER ${o.file}: ${o.reason}`);
  for (const s of stale) console.error(`  STALE ${s.file}: ${s.reason}`);
  if (offenders.length) {
    console.error(
      "lint-ratchet: split the file or reduce its complexity. Do not raise the baseline.",
    );
  }
  if (stale.length) {
    console.error(
      "lint-ratchet: baseline is out of date. Run `npm run lint:ratchet:update` and commit eslint-ratchet.json.",
    );
  }
  process.exit(1);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch((err) => {
    console.error(err);
    process.exit(2);
  });
}
