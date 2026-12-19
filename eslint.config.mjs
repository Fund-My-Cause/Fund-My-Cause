import js from "@eslint/js";
import tsPlugin from "@typescript-eslint/eslint-plugin";
import tsParser from "@typescript-eslint/parser";
import reactHooks from "eslint-plugin-react-hooks";
import nextPlugin from "@next/eslint-plugin-next";
import jsxA11y from "eslint-plugin-jsx-a11y";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pascalCaseComponentFiles = require("./eslint-rules/pascal-case-component-files.js");
const noMixedNullUndefined = require("./eslint-rules/no-mixed-null-undefined.js");
const todoIssueLink = require("./eslint-rules/todo-issue-link.js");
// Length/complexity ratchet (issue #1952). Thresholds and the baseline of
// existing offenders live in eslint-ratchet.json; see scripts/lint-ratchet.mjs.
const lintRatchet = require("./eslint-ratchet.json");

// Keep this list in sync with SCOPE_DIRS in scripts/lint-ratchet.mjs.
const RATCHET_SCOPE = [
  "apps/interface/src/**/*.{ts,tsx}",
  "apps/components-lib/src/**/*.{ts,tsx}",
  "packages/types/src/**/*.{ts,tsx}",
];

// Escape glob metacharacters so paths such as app/[locale]/ match literally.
const escapeGlob = (p) => p.replace(/[[\]()*?{}!+@]/g, "\\$&");

export default [
  {
    ignores: [
      "**/dist/**",
      "**/node_modules/**",
      "**/.next/**",
      "**/coverage/**",
    ],
  },
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 2020,
        sourceType: "module",
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    plugins: {
      "@typescript-eslint": tsPlugin,
      "react-hooks": reactHooks,
      "local-rules": {
        rules: {
          "pascal-case-component-files": pascalCaseComponentFiles,
          "no-mixed-null-undefined": noMixedNullUndefined,
        },
      },
    },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "local-rules/pascal-case-component-files": "error",
      "local-rules/no-mixed-null-undefined": "error",
    },
  },
  {
    files: ["apps/interface/**/*.{ts,tsx}"],
    plugins: {
      "@next/next": nextPlugin,
      "jsx-a11y": jsxA11y,
      "local-rules": {
        rules: {
          "pascal-case-component-files": pascalCaseComponentFiles,
          "todo-issue-link": todoIssueLink,
        },
      },
    },
    rules: {
      "local-rules/todo-issue-link": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          caughtErrors: "none",
        },
      ],
      "@typescript-eslint/no-explicit-any": "error",
      "react-hooks/exhaustive-deps": "error",
      "local-rules/pascal-case-component-files": "error",
      "@next/next/no-img-element": "error",
      "@next/next/no-html-link-for-pages": "error",
      "jsx-a11y/media-has-caption": "error",
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@fund-my-cause/components/src/*"],
              message:
                "Do not import from @fund-my-cause/components internals. Use the package root or a declared subpath export instead.",
            },
            {
              group: [
                "@fund-my-cause/components/*.tsx",
                "@fund-my-cause/components/*.ts",
              ],
              message:
                "Do not import source files directly from @fund-my-cause/components. Use the package root or a declared subpath export instead.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["packages/types/**/*.ts"],
    plugins: {
      "local-rules": {
        rules: {
          "no-mixed-null-undefined": noMixedNullUndefined,
          "todo-issue-link": todoIssueLink,
        },
      },
    },
    rules: {
      "local-rules/no-mixed-null-undefined": "error",
      "local-rules/todo-issue-link": "error",
    },
  },
  {
    files: ["apps/interface/src/**/*.{ts,tsx}"],
    rules: {
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-debugger": "error",
    },
  },
  {
    files: [
      "apps/interface/**/*.test.{ts,tsx}",
      "apps/interface/**/*.spec.{ts,tsx}",
      "apps/interface/**/__tests__/**/*.{ts,tsx}",
      "apps/interface/**/__mocks__/**/*.{ts,tsx}",
      "apps/interface/jest.setup.ts",
      "apps/interface/jest.polyfills.ts",
      "apps/interface/vitest.setup.ts",
      "apps/interface/scripts/**/*.{ts,tsx}",
      "apps/interface/src/lib/analytics/run-job.ts",
    ],
    rules: {
      "no-console": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  {
    // Non-React code: `use` (Playwright fixtures) and `useServer` (graphql-ws)
    // are not React hooks, so the rules-of-hooks heuristic does not apply.
    files: ["services/**/*.{ts,tsx}", "e2e/**/*.{ts,tsx}"],
    rules: {
      "react-hooks/rules-of-hooks": "off",
    },
  },
  {
    files: ["apps/interface/src/lib/graphql/generated.ts"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": "off",
      // Generated by GraphQL codegen; regenerate rather than hand-edit.
      "local-rules/no-mixed-null-undefined": "off",
    },
  },
  {
    files: ["apps/components-lib/**/*.{ts,tsx}"],
    rules: {
      ...js.configs.recommended.rules,
      ...tsPlugin.configs.recommended.rules,
      "no-undef": "off",
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-debugger": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
  {
    files: [
      "apps/components-lib/**/*.test.{ts,tsx}",
      "apps/components-lib/**/*.spec.{ts,tsx}",
      "apps/components-lib/**/__tests__/**/*.{ts,tsx}",
    ],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
      "@typescript-eslint/no-unused-vars": "off",
      "no-console": "off",
      "react-hooks/exhaustive-deps": "off",
    },
  },
  // Components library: TODO/FIXME must link an issue (issue #1954).
  {
    files: ["apps/components-lib/src/**/*.{ts,tsx}"],
    plugins: {
      "local-rules": { rules: { "todo-issue-link": todoIssueLink } },
    },
    rules: {
      "local-rules/todo-issue-link": "error",
    },
  },
  // Length and complexity: global limits for all in-scope files...
  {
    files: RATCHET_SCOPE,
    rules: {
      "max-lines": ["error", { max: lintRatchet.maxLines }],
      complexity: ["error", lintRatchet.maxComplexity],
    },
  },
  // ...then per-file ratchet limits for existing offenders (later blocks win).
  // Their limits equal today's values, so they can shrink but not grow.
  ...Object.entries(lintRatchet.files).map(([file, limit]) => ({
    files: [escapeGlob(file)],
    rules: {
      "max-lines": ["error", { max: limit.lines }],
      complexity: ["error", limit.complexity],
    },
  })),
];
