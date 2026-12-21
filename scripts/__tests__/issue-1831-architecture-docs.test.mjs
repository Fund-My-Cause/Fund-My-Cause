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

test("ADR index links resolve and covers the architecture decision set", () => {
  const index = read("docs/adr/README.md");
  const links = [...index.matchAll(/\]\((\.\/ADR-\d+[^)]+\.md)\)/g)].map(
    (m) => m[1],
  );
  assert.ok(links.length > 0, "ADR index should link to decision records");
  for (const link of links) {
    assert.ok(
      fs.existsSync(path.join(root, "docs/adr", link.slice(2))),
      `Missing ADR: ${link}`,
    );
  }

  const adrText = links
    .map((link) => read(`docs/adr/${link.slice(2)}`))
    .join("\n")
    .toLowerCase();
  for (const topic of [
    "crowdfund",
    "common",
    "indexer",
    "graphql",
    "frontend",
  ]) {
    assert.ok(adrText.includes(topic), `ADR set should document ${topic}`);
  }
});
