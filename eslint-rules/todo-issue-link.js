"use strict";

/**
 * Requires every TODO and FIXME comment to link a tracked issue (issue #1954):
 *   // TODO(#1234): implement the retry path
 * A bare `TODO`, `TODO:`, or prose such as "still TODO'd" is reported.
 * Only comments are checked, not string literals.
 */

const MARKER = /\b(TODO|FIXME)\b/g;
const LINKED_AFTER = /^\(#\d+\)/;

module.exports = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require TODO and FIXME comments to link an issue, e.g. TODO(#1234)",
      recommended: true,
    },
    schema: [],
    messages: {
      unlinked:
        "{{marker}} must link a tracked issue, e.g. {{marker}}(#1234). Open an issue or link an existing one.",
    },
  },
  create(context) {
    const sourceCode = context.sourceCode || context.getSourceCode();

    return {
      Program() {
        for (const comment of sourceCode.getAllComments()) {
          for (const match of comment.value.matchAll(MARKER)) {
            const after = comment.value.slice(match.index + match[0].length);
            if (!LINKED_AFTER.test(after)) {
              context.report({
                loc: comment.loc,
                messageId: "unlinked",
                data: { marker: match[1] },
              });
            }
          }
        }
      },
    };
  },
};
