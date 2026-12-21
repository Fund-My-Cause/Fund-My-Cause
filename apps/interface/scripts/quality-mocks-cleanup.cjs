#!/usr/bin/env node
/**
 * Mock files quality check — Issue #1922
 *
 * Validates __mocks__ directory:
 *  - Every file has at least one export.
 *  - No file imports from another __mocks__ directory (circular).
 *  - All files are under 200 lines.
 *  - File names start with a letter.
 *
 * Exit 0 = all checks pass. Exit 1 = failures.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const MOCKS_DIR = path.join(__dirname, '../src/__mocks__');
const failures = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });
}

const mockFiles = walk(MOCKS_DIR).filter((f) => /\.(ts|tsx|js|jsx)$/.test(f));

if (mockFiles.length === 0) {
  console.error('FAIL: No mock files found in', MOCKS_DIR);
  process.exit(1);
}

for (const file of mockFiles) {
  const name = path.basename(file);
  const content = fs.readFileSync(file, 'utf-8');
  const lines = content.split('\n');

  // Skip styleMock which intentionally has no ES export
  if (name === 'styleMock.js') continue;

  // Must export something
  const hasExport =
    content.includes('export ') ||
    content.includes('export default') ||
    content.includes('module.exports');
  if (!hasExport) {
    failures.push(`${file}: no export found — mock files must export at least one symbol`);
  }

  // No circular mock imports
  const importLines = content.match(/from\s+['"]([^'"]+)['"]/g) ?? [];
  for (const imp of importLines) {
    const importPath = imp.match(/['"]([^'"]+)['"]/)?.[1] ?? '';
    if (!importPath.startsWith('@') && !importPath.startsWith('react') && importPath.includes('__mocks__')) {
      failures.push(`${file}: imports from __mocks__ — circular mock dependency detected: ${importPath}`);
    }
  }

  // Reasonable line count
  if (lines.length >= 200) {
    failures.push(`${file}: ${lines.length} lines — mock files should be under 200 lines`);
  }

  // File name starts with a letter
  const parentDir = path.basename(path.dirname(file));
  if (parentDir === '__mocks__' && !/^[a-zA-Z]/.test(name)) {
    failures.push(`${file}: file name "${name}" does not start with a letter`);
  }
}

if (failures.length > 0) {
  console.error('\n❌  Mock files quality check FAILED:\n');
  failures.forEach((f) => console.error('  ' + f));
  console.error(`\n${failures.length} issue(s) found.\n`);
  process.exit(1);
} else {
  console.log(`✅  Mock files check passed — ${mockFiles.length} file(s) validated.`);
}
