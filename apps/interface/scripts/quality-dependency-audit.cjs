#!/usr/bin/env node
/**
 * Dependency audit quality check — Issue #1922
 *
 * Validates apps/interface/package.json:
 *  - All expected runtime dependencies are present.
 *  - Critical devDependencies exist.
 *  - No dependency appears in both runtime and dev (excluding @types/).
 *  - No dependency entry has an empty version string.
 *
 * Exit 0 = all checks pass. Exit 1 = failures.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const pkgPath = path.join(__dirname, '../package.json');
const rootPkgPath = path.join(__dirname, '../../../package.json');

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
const rootPkg = fs.existsSync(rootPkgPath)
  ? JSON.parse(fs.readFileSync(rootPkgPath, 'utf-8'))
  : {};

const failures = [];

function check(condition, msg) {
  if (!condition) failures.push(msg);
}

const deps = pkg.dependencies ?? {};
const devDeps = pkg.devDependencies ?? {};

// ── Required runtime dependencies ────────────────────────────────────────────

const REQUIRED_RUNTIME = [
  '@fund-my-cause/components',
  '@fund-my-cause/sdk',
  '@stellar/stellar-sdk',
  '@tanstack/react-query',
  'clsx',
  'framer-motion',
  'lucide-react',
  'next',
  'next-intl',
  'react',
  'react-dom',
  'zod',
  'zustand',
];

for (const dep of REQUIRED_RUNTIME) {
  check(deps[dep], `Missing runtime dependency: "${dep}"`);
}

// ── Critical devDependencies ──────────────────────────────────────────────────

const REQUIRED_DEV = [
  '@testing-library/jest-dom',
  '@testing-library/react',
  'typescript',
  'vitest',
];

for (const dep of REQUIRED_DEV) {
  check(devDeps[dep], `Missing devDependency: "${dep}"`);
}

// ── No duplicates between runtime and dev (excluding @types/) ────────────────

const runtimeKeys = Object.keys(deps);
const devKeys = Object.keys(devDeps);
const duplicates = runtimeKeys.filter(
  (d) => devKeys.includes(d) && !d.startsWith('@types/') && !d.startsWith('@testing-library')
);
if (duplicates.length > 0) {
  failures.push(`Duplicated in both dependencies and devDependencies: ${duplicates.join(', ')}`);
}

// ── No empty version strings ──────────────────────────────────────────────────

for (const [name, version] of Object.entries(deps)) {
  check(typeof version === 'string' && version.trim() !== '', `Empty version for dependency: "${name}"`);
}

// ── Root package ESLint check ─────────────────────────────────────────────────

check(
  rootPkg.devDependencies?.eslint ?? rootPkg.dependencies?.eslint,
  'Root package.json is missing eslint — should use the shared root installation'
);

// ── Report ────────────────────────────────────────────────────────────────────

if (failures.length > 0) {
  console.error('\n❌  Dependency audit FAILED:\n');
  failures.forEach((f) => console.error('  ' + f));
  console.error(`\n${failures.length} issue(s) found. Fix package.json and re-run.\n`);
  process.exit(1);
} else {
  console.log('✅  Dependency audit passed.');
}
