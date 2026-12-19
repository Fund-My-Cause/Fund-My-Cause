import { RuleTester } from "eslint";
import tsParser from "@typescript-eslint/parser";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const todoIssueLink = require("../todo-issue-link.js");

const ruleTester = new RuleTester({
  languageOptions: {
    parser: tsParser,
    ecmaVersion: 2022,
    sourceType: "module",
  },
});

ruleTester.run("todo-issue-link", todoIssueLink, {
  valid: [
    { code: "// TODO(#1358): Implement milestone handling", filename: "a.ts" },
    {
      code: "/* FIXME(#12) race on init */\nexport const x = 1;",
      filename: "a.ts",
    },
    { code: "// no marker here at all", filename: "a.ts" },
    { code: 'const label = "TODO: not a comment";', filename: "a.ts" },
  ],
  invalid: [
    {
      code: "// TODO: implement this",
      filename: "a.ts",
      errors: [{ messageId: "unlinked", data: { marker: "TODO" } }],
    },
    {
      code: "// still TODO'd on-chain",
      filename: "a.ts",
      errors: [{ messageId: "unlinked", data: { marker: "TODO" } }],
    },
    {
      code: "/* FIXME fix the race */",
      filename: "a.ts",
      errors: [{ messageId: "unlinked", data: { marker: "FIXME" } }],
    },
    {
      code: "// TODO (#1358) with a space is not the format",
      filename: "a.ts",
      errors: [{ messageId: "unlinked" }],
    },
    {
      code: "// TODO(#1) and TODO bare",
      filename: "a.ts",
      errors: [{ messageId: "unlinked" }],
    },
  ],
});
