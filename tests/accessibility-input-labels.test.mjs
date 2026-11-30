import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("task and search inputs expose accessible names", () => {
  assert.match(html, /<input\\b[^>]*id="taskInput"[^>]*aria-label="Nueva tarea"/);
  assert.match(html, /<input\\b[^>]*id="searchInput"[^>]*aria-label="Consulta de búsqueda"/);
});

test("all visible input, textarea and select controls have an accessible name", () => {
  const labels = [...html.matchAll(/<label\\b([^>]*)>([\\s\\S]*?)<\\/label>/gi)];
  const explicitlyLabelled = new Set(
    labels.map((match) => match[1].match(/\\bfor=["']([^"']+)["']/i)?.[1]).filter(Boolean)
  );
  const controls = [...html.matchAll(/<(input|textarea|select)\\b([^>]*)>/gi)];
  const unnamed = controls.filter((match) => {
    const attributes = match[2];
    const type = attributes.match(/\\btype=["']([^"']+)["']/i)?.[1];
    if (/\\bhidden\\b/i.test(attributes) || type === "hidden") return false;
    if (/\\baria-label=["'][^"']+["']/i.test(attributes)) return false;
    const id = attributes.match(/\\bid=["']([^"']+)["']/i)?.[1];
    if (id && explicitlyLabelled.has(id)) return false;
    return html.slice(0, match.index).lastIndexOf("<label") > html.slice(0, match.index).lastIndexOf("</label>");
  }).map((match) => match[2].match(/\\bid=["']([^"']+)/i)?.[1] || match[1]);
  assert.deepEqual(unnamed, [], "Controls without accessible names: " + unnamed.join(", "));
});
