import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");

test("el editor de personalidad tiene dimensiones contenidas en móvil", () => {
  assert.match(css, /\\.personality-settings textarea\\s*\\{[^}]*min-height:220px;[^}]*height:40vh;[^}]*max-height:600px;/s);
  assert.match(css, /@media\\s*\\(max-width:\\s*600px\\)\\s*\\{\\.personality-settings \\.hero-actions/s);
});
