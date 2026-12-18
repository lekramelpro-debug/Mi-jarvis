import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");

test("respects reduced-motion preferences and disables continuous UI animation", () => {
  const match = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(match, "Missing prefers-reduced-motion media query");
  assert.match(match[1], /animation-duration:\s*0\.01ms\s*!important/);
  assert.match(match[1], /animation-iteration-count:\s*1\s*!important/);
  assert.match(match[1], /transition-duration:\s*0\.01ms\s*!important/);
});
