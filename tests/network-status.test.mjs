import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const app = await readFile(new URL("../app.js", import.meta.url), "utf8");

test("el estado inicial no afirma que la IA esté conectada antes de comprobarla", () => {
  assert.match(html, /id="systemState"[^>]*aria-live="polite"[^>]*>COMPROBANDO RED/);
  assert.doesNotMatch(html, /id="systemState"[^>]*>ASISTENTE CONECTADO</);
});

test("la app refleja los eventos online y offline sin afirmar disponibilidad de la IA", () => {
  assert.match(app, /window\\.addEventListener\\("online", updateNetworkStatus\\)/);
  assert.match(app, /window\\.addEventListener\\("offline", updateNetworkStatus\\)/);
  assert.match(app, /RED DISPONIBLE · IA AÚN NO VERIFICADA/);
  assert.match(app, /SIN RED · MODO LOCAL/);
});
