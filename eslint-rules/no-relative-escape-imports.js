"use strict";

/**
 * Bans relative imports that climb out of their package (issue #1953).
 *
 * Reports a relative specifier when either:
 *   - it goes up three or more levels (`../../..`), or
 *   - it resolves outside the importing file's package root.
 *
 * `services/shared-env` is the one documented escape. Its import is allowed
 * unless it also climbs three or more levels.
 *
 * Autofix (the codemod): when the importing package's tsconfig.json defines a
 * `paths` alias (for example `@/*` -> `src/*`) that covers the target, the
 * specifier is rewritten to that alias. Run it across the repo with
 * `npm run lint:imports:fix`.
 */

const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const HOP_LIMIT = 3;
const ALLOWED_ESCAPE_TARGETS = new Set(["services/shared-env"]);
const aliasCache = new Map();

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function isInside(base, target) {
  const rel = path.relative(base, target);
  return !(rel.startsWith("..") || path.isAbsolute(rel));
}

/** Nearest ancestor of `dir` (inclusive) containing `name`, never above REPO_ROOT. */
function findUp(dir, name) {
  let cur = dir;
  while (isInside(REPO_ROOT, cur)) {
    if (fs.existsSync(path.join(cur, name))) return cur;
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return null;
}

function stripJsonComments(text) {
  return text
    .replace(
      /("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
      (match, str) => (str ? str : ""),
    )
    .replace(/,\s*([}\]])/g, "$1");
}

/** `paths` aliases from a package's tsconfig, as { prefix: "@/", dir: "/abs/src" }. */
function readAliases(tsconfigDir) {
  if (aliasCache.has(tsconfigDir)) return aliasCache.get(tsconfigDir);
  const aliases = [];
  try {
    const json = JSON.parse(
      stripJsonComments(
        fs.readFileSync(path.join(tsconfigDir, "tsconfig.json"), "utf8"),
      ),
    );
    const paths = (json.compilerOptions && json.compilerOptions.paths) || {};
    for (const [key, targets] of Object.entries(paths)) {
      if (!key.endsWith("/*") || !Array.isArray(targets) || !targets.length) {
        continue;
      }
      const dir = path.resolve(tsconfigDir, targets[0].replace(/\/\*$/, ""));
      aliases.push({ prefix: key.slice(0, -1), dir });
    }
  } catch {
    // Unreadable or unparsable tsconfig: no alias, so the rule reports without a fix.
  }
  aliasCache.set(tsconfigDir, aliases);
  return aliases;
}

/** The alias that resolves to `target`, preferring the most specific one. */
function aliasFor(tsconfigDir, target) {
  let best = null;
  for (const alias of readAliases(tsconfigDir)) {
    if (!isInside(alias.dir, target)) continue;
    const rel = toPosix(path.relative(alias.dir, target));
    if (!rel) continue;
    if (!best || alias.dir.length > best.dir.length) {
      best = { dir: alias.dir, spec: alias.prefix + rel };
    }
  }
  return best ? best.spec : null;
}

/** Number of leading `..` segments in a relative specifier. */
function hopsOf(specifier) {
  const parts = specifier.split("/");
  const idx = parts.findIndex((p) => p !== "..");
  return idx === -1 ? parts.length : idx;
}

module.exports = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow relative imports that climb three or more levels or escape the package root; use a tsconfig path alias",
      recommended: true,
    },
    fixable: "code",
    schema: [],
    messages: {
      deep: 'Do not import "{{specifier}}" (climbs {{hops}} levels). Use a path alias such as "@/…" instead.',
      escape:
        'Relative import "{{specifier}}" escapes package root; use a shared alias.',
    },
  },
  create(context) {
    const filename = context.filename || context.getFilename();
    const fileDir = path.dirname(filename);
    const pkgRoot = findUp(fileDir, "package.json") || REPO_ROOT;
    const tsconfigDir = findUp(fileDir, "tsconfig.json");

    function check(sourceNode, specifier) {
      if (typeof specifier !== "string" || !specifier.startsWith(".")) return;

      const target = path.resolve(fileDir, specifier);
      const hops = hopsOf(specifier);
      const deep = hops >= HOP_LIMIT;
      const escapes = !isInside(pkgRoot, target);
      if (!deep && !escapes) return;

      const repoRel = toPosix(path.relative(REPO_ROOT, target)).replace(
        /\.(ts|tsx|mts|cts)$/,
        "",
      );
      if (!deep && ALLOWED_ESCAPE_TARGETS.has(repoRel)) return;

      const alias = tsconfigDir ? aliasFor(tsconfigDir, target) : null;
      const quote = sourceNode.raw ? sourceNode.raw[0] : '"';
      context.report({
        node: sourceNode,
        messageId: deep ? "deep" : "escape",
        data: { specifier, hops },
        fix: alias
          ? (fixer) => fixer.replaceText(sourceNode, `${quote}${alias}${quote}`)
          : null,
      });
    }

    const isRequireLike = (callee) =>
      (callee.type === "Identifier" && callee.name === "require") ||
      (callee.type === "MemberExpression" &&
        callee.object.type === "Identifier" &&
        ["jest", "vi"].includes(callee.object.name) &&
        callee.property.type === "Identifier" &&
        ["mock", "doMock", "requireActual", "unmock"].includes(
          callee.property.name,
        ));

    return {
      ImportDeclaration(node) {
        check(node.source, node.source.value);
      },
      ExportNamedDeclaration(node) {
        if (node.source) check(node.source, node.source.value);
      },
      ExportAllDeclaration(node) {
        check(node.source, node.source.value);
      },
      ImportExpression(node) {
        if (node.source.type === "Literal") {
          check(node.source, node.source.value);
        }
      },
      CallExpression(node) {
        const [first] = node.arguments;
        if (
          isRequireLike(node.callee) &&
          first &&
          first.type === "Literal" &&
          typeof first.value === "string"
        ) {
          check(first, first.value);
        }
      },
    };
  },
};

// Exported for the rule tests.
module.exports._internal = { hopsOf, aliasFor, stripJsonComments };
