import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");

test("el estado inicial no afirma que la IA esté conectada", () => {
  assert.match(html, /id="systemState"[^>]*aria-live="polite"[^>]*>COMPROBANDO RED/);
  assert.doesNotMatch(html, /id="systemState"[^>]*>ASISTENTE CONECTADO</);
});

test("los eventos de red actualizan el estado sin afirmar disponibilidad IA", () => {
  assert.ok(app.includes('window.addEventListener("online", updateNetworkStatus)'));
  assert.ok(app.includes('window.addEventListener("offline", updateNetworkStatus)'));
  assert.ok(app.includes("RED DISPONIBLE · IA AÚN NO VERIFICADA"));
  assert.ok(app.includes("SIN RED · MODO LOCAL"));
});


test("el indicador de conexión permanece visible en tablet y móvil", () => {
  assert.match(css, /@media\s*\(max-width:850px\)[\s\S]*?\.system-state\s*\{\s*display:block/);
});


test("el indicador cambia también su estilo visual cuando se pierde la red", () => {
  assert.ok(app.includes('state.closest(".system-state")?.classList.toggle("offline", !online)'));
  assert.match(css, /\.system-state\.offline i\s*\{/);
});


test("no vuelve a afirmar que la IA está conectada después de responder", () => {
  assert.ok(app.includes('if ($("systemState").textContent === "RESPUESTA LISTA") updateNetworkStatus()'));
  assert.doesNotMatch(app, /if \(\$\("systemState"\)\.textContent === "RESPUESTA LISTA"\) \$\("systemState"\)\.textContent = "ASISTENTE CONECTADO"/);
});


test("la interfaz no presenta los motores de IA como conectados antes de comprobarlos", () => {
  assert.ok(html.includes("Motores IA · estado no verificado"));
  assert.ok(html.includes("IA · ESTADO NO VERIFICADO"));
  assert.ok(html.includes("El estado de los motores de IA se comprueba al enviar un mensaje."));
  assert.doesNotMatch(html, /IA CONECTADA|Estoy conectado y preparado/);
});
