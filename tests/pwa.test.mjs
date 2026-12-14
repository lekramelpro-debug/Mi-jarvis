import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const serviceWorker = await readFile(new URL("../service-worker.js", import.meta.url), "utf8");

test("mantiene visible una alternativa manual cuando el navegador no ofrece instalación automática", () => {
  assert.match(app, /if \(!installPrompt\)\s*\{[\s\S]*?Añadir a pantalla de inicio/);
  assert.match(app, /installButton\.hidden = false/);
  assert.match(app, /beforeinstallprompt/);
});

test("oculta el acceso de instalación cuando la PWA ya está instalada", () => {
  assert.match(app, /display-mode:\s*standalone/);
  assert.match(app, /window\.addEventListener\("appinstalled"/);
  assert.match(app, /installButton\.hidden = true/);
});

test("la página y el service worker usan la misma versión de caché", () => {
  const htmlVersion = html.match(/app\.js\?v=jarvis-(\d+)/)?.[1];
  const cacheVersion = serviceWorker.match(/jarvis-cache-v(\d+)/)?.[1];
  const workerAppVersion = serviceWorker.match(/app\.js\?v=jarvis-(\d+)/)?.[1];
  assert.ok(htmlVersion, "Falta versión de app.js en index.html");
  assert.equal(cacheVersion, htmlVersion);
  assert.equal(workerAppVersion, htmlVersion);
});

test("actualiza la PWA desde la red y conserva fallback cuando no hay conexión", () => {
  const networkFetch = serviceWorker.indexOf("fetch(event.request)");
  const cacheFallback = serviceWorker.indexOf("caches.match(event.request)");
  assert.ok(networkFetch >= 0, "Falta la petición de red");
  assert.ok(cacheFallback > networkFetch, "La caché debe consultarse después de fallar la red");
  assert.match(serviceWorker, /\.catch\(async \(\) =>/);
  assert.match(serviceWorker, /event\.request\.mode === "navigate"/);
  assert.match(serviceWorker, /caches\.match\("\.\/index\.html"\)/);
});

test("mantiene viva la actualización de caché sin retrasar la respuesta de red", () => {
  assert.match(serviceWorker, /const networkResponse = fetch\(event\.request\)/);
  assert.match(serviceWorker, /const cacheUpdate = networkResponse\.then/);
  const waitUntil = serviceWorker.indexOf("event.waitUntil(cacheUpdate)");
  const respondWith = serviceWorker.indexOf("event.respondWith(", waitUntil);
  assert.ok(waitUntil >= 0, "La escritura de caché debe prolongar el evento de forma controlada");
  assert.ok(respondWith > waitUntil, "waitUntil debe registrarse sincrónicamente antes de responder");
  assert.match(serviceWorker, /networkResponse\.catch\(async \(\) =>/);
});

test("espera a la caché y a clients.claim antes de completar el ciclo de vida", () => {
  const installStart = serviceWorker.indexOf('self.addEventListener("install"');
  const activateStart = serviceWorker.indexOf('self.addEventListener("activate"');
  const fetchStart = serviceWorker.indexOf('self.addEventListener("fetch"');
  const installBlock = serviceWorker.slice(installStart, activateStart);
  const activateBlock = serviceWorker.slice(activateStart, fetchStart);
  assert.match(installBlock, /event\.waitUntil\([\s\S]*?self\.skipWaiting\(\)/);
  assert.match(activateBlock, /event\.waitUntil\([\s\S]*?self\.clients\.claim\(\)/);
});

test("solo elimina cachés antiguas propiedad de JARVIS y conserva cachés de otras apps", () => {
  assert.match(serviceWorker, /const CACHE_PREFIX = "jarvis-cache-"/);
  assert.match(serviceWorker, /keys\.filter\(key => key\.startsWith\(CACHE_PREFIX\) && key !== CACHE_NAME\)/);
  assert.doesNotMatch(serviceWorker, /keys\.filter\(key => key !== CACHE_NAME\)/);
});

test("invalida la caché PWA al actualizar el frontend", () => {
  const htmlVersion = html.match(/app\.js\?v=jarvis-(\d+)/)?.[1];
  const cacheVersion = serviceWorker.match(/jarvis-cache-v(\d+)/)?.[1];
  const workerAppVersion = serviceWorker.match(/app\.js\?v=jarvis-(\d+)/)?.[1];
  assert.equal(cacheVersion, "46");
  assert.equal(htmlVersion, cacheVersion);
  assert.equal(workerAppVersion, cacheVersion);
});


test("la activación real solo elimina cachés antiguas de JARVIS", async () => {
  const { runInNewContext } = await import("node:vm");
  const handlers = new Map();
  const deleted = [];
  let claimed = false;
  const cacheNames = [
    "jarvis-cache-v44",
    "jarvis-cache-v45",
    "another-app-cache-v3",
    "workbox-precache-v2"
  ];

  runInNewContext(serviceWorker, {
    self: {
      addEventListener: (name, handler) => handlers.set(name, handler),
      clients: { claim: async () => { claimed = true; } }
    },
    caches: {
      keys: async () => cacheNames,
      delete: async name => { deleted.push(name); return true; }
    },
    Promise
  });

  let activation;
  handlers.get("activate")({ waitUntil: promise => { activation = promise; } });
  await activation;

  assert.deepEqual(deleted, ["jarvis-cache-v44", "jarvis-cache-v45"]);
  assert.equal(claimed, true);
});


test("no almacena respuestas privadas, autenticadas o marcadas no-store", async () => {
  const { runInNewContext } = await import("node:vm");
  const context = { self: { addEventListener() {} } };
  runInNewContext(serviceWorker, context);
  const shouldCacheResponse = context.shouldCacheResponse;
  const response = cacheControl => ({
    ok: true,
    headers: { get: name => name === "Cache-Control" ? cacheControl : null }
  });
  const request = (authorization = false, cache = "default") => ({
    headers: { has: name => name === "Authorization" && authorization },
    cache
  });

  assert.equal(shouldCacheResponse(request(), response("public, max-age=60")), true);
  assert.equal(shouldCacheResponse(request(true), response("public, max-age=60")), false);
  assert.equal(shouldCacheResponse(request(false, "no-store"), response("public")), false);
  assert.equal(shouldCacheResponse(request(), response("private, max-age=60")), false);
  assert.equal(shouldCacheResponse(request(), response("no-store")), false);
  assert.equal(shouldCacheResponse(request(), { ...response("public"), ok: false }), false);
});
