#!/usr/bin/env node
/**
 * Enforces the repo-wide custom ESLint rules (Issue #1948).
 *
 * The rules in `eslint-rules/` are enabled for every TypeScript workspace via
 * `eslint.config.mjs`. Other lint findings in the repo are tracked separately;
 * this guard fails only when one of the custom `local-rules/*` reports a
 * violation, so it can run in CI without being blocked by unrelated debt.
 *
 * Usage: node scripts/check-custom-lint-rules.mjs
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TARGETS = ["apps", "packages", "sdks/js/src", "services"];
const CUSTOM_RULE_PREFIX = "local-rules/";

let raw;
try {
  raw = execFileSync(
    path.join(ROOT, "node_modules/.bin/eslint"),
    ["-f", "json", ...TARGETS],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
} catch (err) {
  // ESLint exits non-zero when any rule reports; the JSON report is still on stdout.
  if (typeof err.stdout !== "string" || err.stdout.length === 0) throw err;
  raw = err.stdout;
}

const results = JSON.parse(raw);
const violations = [];
for (const file of results) {
  for (const msg of file.messages) {
    if (msg.ruleId?.startsWith(CUSTOM_RULE_PREFIX)) {
      violations.push({
        file: path.relative(ROOT, file.filePath),
        line: msg.line,
        rule: msg.ruleId,
        message: msg.message,
      });
    }
  }
}

if (violations.length > 0) {
  console.error(`Custom lint rule violations (${violations.length}):`);
  for (const v of violations) {
    console.error(`  ${v.file}:${v.line}  ${v.rule}  ${v.message}`);
  }
  process.exit(1);
}

console.log("Custom lint rules: no violations across workspaces.");
