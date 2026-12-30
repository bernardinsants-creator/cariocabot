"use strict";
importScripts("guardados.js");
const CAIXA = "cariocabot-5", ARQUIVOS = ["./", "app.js", "aovivo.js", "campeonatos.js", "resultados.js", "guardados.js", "chave.js", "manifest.webmanifest", "icone-180.png", "icone-192.png"];

self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(CAIXA).then(c => c.addAll(ARQUIVOS))); });
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const nome of await caches.keys()) if (nome.startsWith("cariocabot-") && nome !== CAIXA) await caches.delete(nome);
  await self.clients.claim();
})()));
// Primeiro a internet; sem ela, abre com o que já está no aparelho.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CAIXA);
    try {
      const r = await fetch(e.request);
      if (r.ok) await c.put(e.request, r.clone());
      return r;
    } catch (erro) { return await c.match(e.request, {ignoreSearch: true}) || Promise.reject(erro); }
  })());
});

self.addEventListener("push", e => e.waitUntil((async () => {
  let a;
  try { a = e.data.json(); } catch { a = {id: "outro", tipo: "outro", titulo: "CariocaBot", texto: "Chegou um aviso novo.", quando: Math.floor(Date.now() / 1000)}; }
  // O iPhone exige mostrar todo aviso que chega: guardar nunca pode impedir isso.
  try {
    await guardarAviso(a);
    await guardarEstado("ligado", (await self.registration.pushManager.getSubscription())?.endpoint || "");
    for (const tela of await self.clients.matchAll({type: "window", includeUncontrolled: true})) tela.postMessage("novo");
  } catch {}
  await self.registration.showNotification(a.titulo, {body: a.texto, tag: a.id, icon: "icone-192.png", timestamp: a.quando * 1000, lang: "pt-BR"});
})()));
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil((async () => {
    const [tela] = await self.clients.matchAll({type: "window", includeUncontrolled: true});
    return tela ? tela.focus() : self.clients.openWindow("./");
  })());
});
