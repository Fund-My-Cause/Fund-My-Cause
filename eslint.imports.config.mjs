// ESLint config for the import-alias rule (issue #1953).
// Run through scripts/lint-imports.mjs (`npm run lint:imports`, or `npm run lint:imports:fix`).
// Kept separate from eslint.config.mjs so services/ and sdks/ get this one rule only.
import tsParser from "@typescript-eslint/parser";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const noRelativeEscapeImports = require("./eslint-rules/no-relative-escape-imports.js");

const plugins = {
  "local-rules": {
    rules: { "no-relative-escape-imports": noRelativeEscapeImports },
  },
};
const rules = { "local-rules/no-relative-escape-imports": "error" };
const ignores = [
  "**/node_modules/**",
  "**/dist/**",
  "**/.next/**",
  "**/target/**",
  "**/coverage/**",
];
const scope = ["apps", "packages", "services", "sdks"];

export default [
  // Other rules are off here, so their disable comments look unused. Do not let
  // the codemod strip them (ESLint --fix removes unused directives by default).
  { ignores, linterOptions: { reportUnusedDisableDirectives: "off" } },
  {
    files: scope.map((d) => `${d}/**/*.{ts,mts,cts}`),
    linterOptions: { reportUnusedDisableDirectives: "off" },
    languageOptions: {
      parser: tsParser,
      ecmaVersion: 2022,
      sourceType: "module",
    },
    plugins,
    rules,
  },
  {
    files: scope.map((d) => `${d}/**/*.tsx`),
    languageOptions: {
      parser: tsParser,
      ecmaVersion: 2022,
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins,
    rules,
  },
];
