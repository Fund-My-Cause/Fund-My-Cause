import { RuleTester } from "eslint";
import tsParser from "@typescript-eslint/parser";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
const rule = require("../no-relative-escape-imports.js");

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const inInterface = (rel) => path.join(ROOT, "apps/interface/src", rel);

const ruleTester = new RuleTester({
  languageOptions: {
    parser: tsParser,
    ecmaVersion: 2022,
    sourceType: "module",
  },
});

ruleTester.run("no-relative-escape-imports", rule, {
  valid: [
    {
      code: `import { a } from "./a";\nimport { b } from "../../types/index";`,
      filename: inInterface("lib/example.ts"),
    },
    {
      code: `import { Campaign } from "@fund-my-cause/types";\nimport { f } from "@/lib/format";`,
      filename: inInterface("lib/example.ts"),
    },
    {
      code: `import { loadEnv } from "../shared-env";`,
      filename: path.join(ROOT, "services/graphql-api/env.ts"),
    },
    {
      code: `import { z } from "zod";`,
      filename: inInterface("lib/example.ts"),
    },
  ],
  invalid: [
    {
      code: `import { fixture } from "../../../../fixtures/campaign";`,
      filename: inInterface("lib/example.ts"),
      errors: [{ messageId: "deep" }],
      output: `import { fixture } from "@fixtures/campaign";`,
    },
    {
      code: `import { createMockHorizonServer } from "../../../test-utils/stellar-mocks";`,
      filename: inInterface("lib/soroban/__tests__/tx-builders.test.ts"),
      errors: [{ messageId: "deep" }],
      output: `import { createMockHorizonServer } from "@/test-utils/stellar-mocks";`,
    },
    {
      code: `jest.mock("../../../test-utils/stellar-mocks", () => ({}));`,
      filename: inInterface("lib/soroban/__tests__/tx-builders.test.ts"),
      errors: [{ messageId: "deep" }],
      output: `jest.mock("@/test-utils/stellar-mocks", () => ({}));`,
    },
    {
      // No tsconfig alias covers packages/types/src, so it is reported without a fix.
      code: `import { x } from "../../../other";`,
      filename: path.join(ROOT, "packages/types/src/a/b/c.ts"),
      errors: [{ messageId: "deep" }],
      output: null,
    },
    {
      // Climbs four levels: reported as deep (no alias covers this target).
      code: `import { s } from "../../../../services/shared-env";`,
      filename: path.join(ROOT, "apps/components-lib/src/x.ts"),
      errors: [{ messageId: "deep" }],
      output: null,
    },
    {
      code: `import { k } from "../../fixtures/x";`,
      filename: path.join(ROOT, "packages/types/src/index.ts"),
      errors: [{ messageId: "escape" }],
      output: null,
    },
  ],
});
