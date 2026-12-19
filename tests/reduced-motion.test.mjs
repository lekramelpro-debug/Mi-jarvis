import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");

test("respects reduced-motion preferences and disables continuous UI animation", () => {
  const blocks = [...css.matchAll(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/g)];
  assert.ok(blocks.length > 0, "Missing prefers-reduced-motion media query");
  const rules = blocks.map((match) => match[1]).join("\n");
  assert.match(rules, /animation-duration:\s*0\.01ms\s*!important/);
  assert.match(rules, /animation-iteration-count:\s*1\s*!important/);
  assert.match(rules, /transition-duration:\s*0\.01ms\s*!important/);
});
