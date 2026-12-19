#!/usr/bin/env node
// Runs the `no-relative-escape-imports` rule across the workspace (issue #1953).
//
//   node scripts/lint-imports.mjs         report violations (exit 1 if any)
//   node scripts/lint-imports.mjs --fix   codemod: rewrite them to tsconfig path aliases
//
// Only this rule's messages are reported. Other rules are off in this config, so their
// disable comments are ignored. Files that fail to parse are listed as warnings rather than
// failing the check: those are pre-existing syntax breakage, reported separately.
import { ESLint } from "eslint";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const RULE_ID = "local-rules/no-relative-escape-imports";
export const TARGET_DIRS = ["apps", "packages", "services", "sdks"];
const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

/** Split results into this rule's violations and files that failed to parse. */
export function selectMessages(results) {
  const violations = [];
  const parseErrors = [];
  for (const result of results) {
    for (const msg of result.messages) {
      if (msg.ruleId === RULE_ID) {
        violations.push({ filePath: result.filePath, ...msg });
      } else if (msg.fatal) {
        parseErrors.push({ filePath: result.filePath, ...msg });
      }
    }
  }
  return { violations, parseErrors };
}

async function main() {
  const fix = process.argv.includes("--fix");
  const eslint = new ESLint({
    cwd: ROOT,
    overrideConfigFile: resolve(ROOT, "eslint.imports.config.mjs"),
    fix,
  });
  const results = await eslint.lintFiles(TARGET_DIRS);

  if (fix) {
    await ESLint.outputFixes(results);
    const fixed = results.filter((r) => r.output !== undefined).length;
    console.log(`lint-imports: applied fixes to ${fixed} file(s)`);
  }

  const { violations, parseErrors } = selectMessages(results);
  for (const m of parseErrors) {
    const rel = m.filePath.slice(ROOT.length + 1);
    console.warn(
      `  warning (not checked, parse error) ${rel}:${m.line}:${m.column}  ${m.message}`,
    );
  }
  if (violations.length === 0) {
    console.log(
      `lint-imports: clean (${results.length} files scanned, ${parseErrors.length} not parsed)`,
    );
    return;
  }
  for (const m of violations) {
    const rel = m.filePath.slice(ROOT.length + 1);
    console.error(`  ${rel}:${m.line}:${m.column}  ${m.message}`);
  }
  console.error(`lint-imports: ${violations.length} violation(s)`);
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
