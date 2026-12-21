#!/usr/bin/env node
/**
 * Hooks orphan ratchet quality check — Issue #1922
 *
 * A hook module under src/hooks is "orphaned" when no non-test source file
 * outside its own module imports it by name.  This script pins the current
 * set of known orphans and fails when:
 *  - A new hook is added without any caller (new dead code).
 *  - An orphan is removed or wired up without shrinking the allowlist.
 *
 * Run with:  node scripts/quality-hooks-orphan.cjs
 *
 * Exit 0 = ratchet passes. Exit 1 = failures (actionable output printed).
 */
'use strict';

const fs = require('fs');
const path = require('path');

const SRC_ROOT = path.join(__dirname, '../src');
const HOOKS_DIR = path.join(SRC_ROOT, 'hooks');

// Hooks currently without any caller outside their own file.
// Remove entries as they are deleted or wired up.
const KNOWN_ORPHAN_HOOKS = [
  'use-error-tracking',
  'useAdvancedSearch',
  'useCampaignDetail',
  'useContractError',
  'useFormValidation',
  'useInfiniteScroll',
  'useRTL',
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });
}

function isSourceFile(filePath) {
  const ext = path.extname(filePath);
  return (ext === '.ts' || ext === '.tsx') && !/\.test\.tsx?$/.test(filePath);
}

function hookModuleNames() {
  if (!fs.existsSync(HOOKS_DIR)) return [];
  return fs.readdirSync(HOOKS_DIR)
    .filter((f) => isSourceFile(f) && f !== 'index.ts')
    .map((f) => path.basename(f, path.extname(f)));
}

const sourceFiles = walk(SRC_ROOT).filter(isSourceFile);

function isReferenced(hook) {
  const namePattern = new RegExp(`\\b${hook}\\b`);
  return sourceFiles.some((file) => {
    if (file.startsWith(HOOKS_DIR + path.sep + hook + '.')) return false;
    return namePattern.test(fs.readFileSync(file, 'utf-8'));
  });
}

// ── Checks ────────────────────────────────────────────────────────────────────

const failures = [];
const modules = hookModuleNames();
const moduleSet = new Set(modules);

// 1. Every hook is either referenced or on the known-orphan list
const actualOrphans = modules.filter((h) => !isReferenced(h)).sort();
const expectedOrphans = [...KNOWN_ORPHAN_HOOKS].sort();

const unexpectedOrphans = actualOrphans.filter((h) => !KNOWN_ORPHAN_HOOKS.includes(h));
if (unexpectedOrphans.length > 0) {
  failures.push(
    `New orphan hook(s) detected — add a caller or add to KNOWN_ORPHAN_HOOKS:\n    ${unexpectedOrphans.join('\n    ')}`
  );
}

const resolvedOrphans = KNOWN_ORPHAN_HOOKS.filter((h) => moduleSet.has(h) && isReferenced(h));
if (resolvedOrphans.length > 0) {
  failures.push(
    `Orphan(s) now referenced — remove from KNOWN_ORPHAN_HOOKS in this script:\n    ${resolvedOrphans.join('\n    ')}`
  );
}

// 2. Known-orphan list only names modules that exist
const missingFromDisk = KNOWN_ORPHAN_HOOKS.filter((h) => !moduleSet.has(h));
if (missingFromDisk.length > 0) {
  failures.push(
    `Known-orphan list references hook(s) that do not exist — remove them:\n    ${missingFromDisk.join('\n    ')}`
  );
}

// ── Report ────────────────────────────────────────────────────────────────────

if (failures.length > 0) {
  console.error('\n❌  Hooks orphan ratchet FAILED:\n');
  failures.forEach((f) => console.error('  ' + f));
  console.error(`\n${failures.length} issue(s) found.\n`);
  process.exit(1);
} else {
  console.log(
    `✅  Hooks orphan ratchet passed — ${actualOrphans.length} known orphan(s), none new.`
  );
}
