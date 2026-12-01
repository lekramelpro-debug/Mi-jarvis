import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");

function isNonVisibleControl(attributes) {
  const type = attributes.match(/\\btype\\s*=\\s*(?:"([^"]+)"|'([^']+)'|([^\\s>]+))/i);
  const typeValue = (type?.[1] || type?.[2] || type?.[3] || "").toLowerCase();
  const hasHiddenAttribute = /(?:^|\\s)hidden(?:\\s|=|$)/i.test(attributes);
  return hasHiddenAttribute || typeValue === "hidden";
}

test("aria-hidden alone does not exempt a visible control from accessibility checks", () => {
  assert.equal(isNonVisibleControl('aria-hidden="true"'), false);
  assert.equal(isNonVisibleControl('hidden'), true);
  assert.equal(isNonVisibleControl('type="hidden"'), true);
});

test("task and search inputs expose accessible names", () => {
  assert.match(html, /<input\b[^>]*id="taskInput"[^>]*aria-label="Nueva tarea"/);
  assert.match(html, /<input\b[^>]*id="searchInput"[^>]*aria-label="Consulta de búsqueda"/);
});

test("all visible input, textarea and select controls have an accessible name", () => {
  const labels = [...html.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/gi)];
  const explicitlyLabelled = new Set();

  for (const label of labels) {
    const target = label[1].match(/\bfor=["']([^"']+)["']/i)?.[1];
    if (target) explicitlyLabelled.add(target);
    // A wrapping label names its control even without a "for" attribute.
    for (const control of label[2].matchAll(/<(?:input|textarea|select)\b[^>]*\bid=["']([^"']+)["']/gi)) {
      explicitlyLabelled.add(control[1]);
    }
  }

  const controls = [...html.matchAll(/<(input|textarea|select)\b([^>]*)>/gi)];
  const unnamed = controls.filter((match) => {
    const attributes = match[2];
    const type = attributes.match(/\btype=["']([^"']+)["']/i)?.[1];
    if (/\bhidden\b/i.test(attributes) || type === "hidden") return false;
    if (/\baria-label=["'][^"']+["']/i.test(attributes)) return false;
    const id = attributes.match(/\bid=["']([^"']+)["']/i)?.[1];
    return !id || !explicitlyLabelled.has(id);
  }).map((match) => match[2].match(/\bid=["']([^"']+)/i)?.[1] || match[1]);

  assert.deepEqual(unnamed, [], "Controls without accessible names: " + unnamed.join(", "));
});
