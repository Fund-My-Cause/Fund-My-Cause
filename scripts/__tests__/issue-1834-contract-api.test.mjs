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

test("contract API reference documents every public crowdfund entrypoint", () => {
  const source = read("contracts/crowdfund/src/lib.rs");
  const docs = read("docs/contract-api.md");
  const publicMethods = [...source.matchAll(/^\s*pub fn\s+(\w+)\s*\(/gm)].map(
    (match) => match[1],
  );
  assert.ok(
    publicMethods.length > 0,
    "Crowdfund contract should expose public entrypoints",
  );

  const missing = publicMethods.filter(
    (method) => !new RegExp(`\\b${method}\\b`).test(docs),
  );
  assert.deepEqual(
    missing,
    [],
    "Every public crowdfund entrypoint should appear in the API reference",
  );
});

test("contract error reference includes each error name and discriminant", () => {
  const source = read("contracts/crowdfund/src/errors.rs");
  const docs = read("docs/api/errors.md");
  const errors = [...source.matchAll(/^\s*(\w+)\s*=\s*(\d+),/gm)].map(
    (match) => ({ name: match[1], code: match[2] }),
  );
  assert.ok(
    errors.length > 0,
    "Contract error enum should define documented errors",
  );

  const missing = errors.filter(
    ({ name, code }) =>
      !new RegExp(`\\|\\s*${code}\\s*\\|\\s*\`${name}\``).test(docs),
  );
  assert.deepEqual(
    missing,
    [],
    "Every contract error code should appear in the error reference",
  );
});
