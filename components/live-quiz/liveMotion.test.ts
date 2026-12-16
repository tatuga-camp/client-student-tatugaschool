import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(__dirname, "liveMotion.css"), "utf8");

// A forwards fill holds the end keyframe and overrides class styles such as
// opacity-40 (dimmed choice) on the same element, so pop and fade must not use it.
test("lq-pop and lq-fade animations do not hold their end state", () => {
  const decls = css.match(/animation:\s*lq-(pop|fade)\b[^;]*;/g) ?? [];
  assert.ok(decls.length >= 2);
  for (const d of decls) {
    assert.match(d, /\bbackwards\b/, d);
    assert.doesNotMatch(d, /\b(both|forwards)\b/, d);
  }
});
