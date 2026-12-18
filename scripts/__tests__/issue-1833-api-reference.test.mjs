import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("GraphQL schema documentation is generated and committed", () => {
  const script = read("services/graphql-api/scripts/generate-schema-docs.ts");
  assert.match(script, /docs\/api\/graphql\.md/);
  for (const output of [
    "docs/api/graphql.md",
    "docs/api/graphql-schema.md",
    "docs/api/graphql-schema.sdl",
  ]) {
    assert.ok(
      fs.existsSync(path.join(root, output)),
      `Missing generated schema reference: ${output}`,
    );
  }
});

test("public SDK methods have generated reference pages and the root README links API docs", () => {
  const client = read("sdks/js/src/client.ts");
  const sdkDocs = path.join(root, "docs/api/sdk-js/classes/FmcClient.md");
  const methodNames = [
    ...client.matchAll(/^\s{2}(?:async\s+)?([A-Za-z_$][\w$]*)\s*\(/gm),
  ]
    .map((match) => match[1])
    .filter((name) => name !== "constructor");
  const methodDoc = fs.readFileSync(sdkDocs, "utf8");

  assert.ok(
    methodNames.length > 0,
    "SDK client should expose documented methods",
  );
  for (const method of methodNames) {
    assert.ok(
      methodDoc.includes(method),
      `SDK reference should include ${method}`,
    );
  }
  assert.match(read("README.md"), /\[docs\/api\/\]/);
});
