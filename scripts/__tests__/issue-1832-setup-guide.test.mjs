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

test("canonical setup guide lists the required developer prerequisites", () => {
  const setup = read("docs/SETUP.md");
  assert.match(setup, /^## Prerequisites/m);
  for (const tool of [
    "Rust",
    "wasm32",
    "Node.js",
    "Python",
    "Stellar CLI",
    "Docker",
  ]) {
    assert.ok(setup.includes(tool), `Setup guide should list ${tool}`);
  }
});

test("other onboarding entry points direct readers to the canonical setup", () => {
  const quickstart = read("docs/LOCAL_DEVELOPMENT_QUICKSTART.md");
  const contributing = read("CONTRIBUTING.md");
  const readme = read("README.md");
  assert.match(quickstart, /\]\(\.\/SETUP\.md\)/);
  assert.match(contributing, /docs\/SETUP\.md/);
  assert.match(readme, /docs\/SETUP\.md/);
});
