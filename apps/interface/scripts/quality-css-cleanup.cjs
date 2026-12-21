#!/usr/bin/env node
/**
 * CSS cleanup quality check — Issue #1922
 *
 * Verifies that removed CSS classes are no longer present in globals.css /
 * rtl.css and that core design-system classes are preserved.
 *
 * Exit 0 = all checks pass.
 * Exit 1 = one or more failures (printed to stderr with actionable context).
 */
'use strict';

const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '../src/app');
const globalsCss = fs.readFileSync(path.join(SRC, 'globals.css'), 'utf-8');
const rtlCss = fs.readFileSync(path.join(SRC, 'rtl.css'), 'utf-8');

const failures = [];

// ── Classes that must NOT be present (were removed) ──────────────────────────

function assertAbsent(css, pattern, label) {
  if (css.match(pattern)) {
    failures.push(`FAIL: ${label} — found '${pattern}' but it should have been removed`);
  }
}

assertAbsent(globalsCss, /\.container-responsive/, 'globals.css: .container-responsive');
assertAbsent(globalsCss, /\.touch-target/, 'globals.css: .touch-target');
assertAbsent(rtlCss, /\.flex-row-reverse-rtl/, 'rtl.css: .flex-row-reverse-rtl');
assertAbsent(rtlCss, /\.rtl-flip-x/, 'rtl.css: .rtl-flip-x');
assertAbsent(rtlCss, /\.rtl-progress/, 'rtl.css: .rtl-progress');
assertAbsent(rtlCss, /\.breadcrumb-separator/, 'rtl.css: .breadcrumb-separator');
assertAbsent(rtlCss, /\.icon-directional/, 'rtl.css: .icon-directional');
assertAbsent(rtlCss, /\.toast-container/, 'rtl.css: .toast-container');
assertAbsent(rtlCss, /\.modal-close/, 'rtl.css: .modal-close');
assertAbsent(rtlCss, /\.dropdown-menu/, 'rtl.css: .dropdown-menu');

// ── Classes that MUST be present (core design system) ────────────────────────

function assertPresent(css, pattern, label) {
  if (!css.match(pattern)) {
    failures.push(`FAIL: ${label} — '${pattern}' missing from CSS but required`);
  }
}

assertPresent(globalsCss, /\.ds-card/, 'globals.css: .ds-card');
assertPresent(globalsCss, /\.ds-btn-primary/, 'globals.css: .ds-btn-primary');
assertPresent(globalsCss, /\.ds-btn-ghost/, 'globals.css: .ds-btn-ghost');
assertPresent(globalsCss, /\.ds-input/, 'globals.css: .ds-input');
assertPresent(globalsCss, /\.animate-shimmer/, 'globals.css: .animate-shimmer');
assertPresent(globalsCss, /\.skeleton-shimmer/, 'globals.css: .skeleton-shimmer');
assertPresent(globalsCss, /\.animate-fade-in/, 'globals.css: .animate-fade-in');
assertPresent(globalsCss, /\.sr-only/, 'globals.css: .sr-only');
assertPresent(rtlCss, /\.ps-/, 'rtl.css: logical .ps- utilities');
assertPresent(rtlCss, /\.pe-/, 'rtl.css: logical .pe- utilities');
assertPresent(rtlCss, /\.ms-/, 'rtl.css: logical .ms- utilities');
assertPresent(rtlCss, /\.me-/, 'rtl.css: logical .me- utilities');

// ── Report ────────────────────────────────────────────────────────────────────

if (failures.length > 0) {
  console.error('\n❌  CSS cleanup check FAILED:\n');
  failures.forEach((f) => console.error('  ' + f));
  console.error(`\n${failures.length} check(s) failed. Fix the issues above and re-run.\n`);
  process.exit(1);
} else {
  console.log('✅  CSS cleanup check passed — all classes in expected state.');
}
