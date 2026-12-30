"use strict";
const $ = id => document.getElementById(id);
const el = (tag, classe, ...filhos) => { const e = document.createElement(tag); if (classe) e.className = classe; e.append(...filhos); return e; };
const reais = (v, sinal) => (v < 0 ? "-" : v > 0 && sinal ? "+" : "") + Math.abs(v).toLocaleString("pt-BR", {style: "currency", currency: "BRL"});
const BRASILIA = {timeZone: "America/Sao_Paulo"};
const dia = t => new Date(t).toLocaleDateString("sv-SE", BRASILIA);  // aaaa-mm-dd
const instalado = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let refazer = false;

function nomeDoDia(d) {
  if (d === dia(Date.now())) return "Hoje";
  if (d === dia(Date.now() - 864e5)) return "Ontem";
  return new Date(d + "T12:00:00").toLocaleDateString("pt-BR", {weekday: "long", day: "2-digit", month: "2-digit"});
}
function guia(titulo, texto, passos = [], botao = "", acao = null) {
  $("g-titulo").textContent = titulo; $("g-texto").textContent = texto; $("recado").textContent = "";
  $("g-passos").replaceChildren(...passos.map(partes => el("li", "", el("span", "", ...partes.map((p, i) => i % 2 ? el("b", "", p) : p)))));
  $("g-passos").hidden = !passos.length; $("g-botao").hidden = !botao; $("g-botao").textContent = botao;
  $("g-botao").onclick = async () => {
    $("g-botao").disabled = true;
    try { await acao(); } catch { $("recado").textContent = "Não deu certo. Confira a internet e tente de novo."; }
    $("g-botao").disabled = false;
  };
  $("guia").hidden = false;
}

const emBytes = t => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const emTexto = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const inscrever = async () => (await navigator.serviceWorker.ready).pushManager.subscribe({userVisibleOnly: true, applicationServerKey: emBytes(CHAVE)});
const codigo = i => "CARIOCA-" + emTexto(new TextEncoder().encode(JSON.stringify({endpoint: i.endpoint, p256dh: emTexto(i.getKey("p256dh")), auth: emTexto(i.getKey("auth"))})));

async function ativar() {
  // O iPhone só pergunta se o pedido vier direto do toque no botão.
  if (await Notification.requestPermission() === "granted") await inscrever();
  await mostrar();
}
async function mostrarGuia() {
  if (iphone && !instalado) return guia("Coloque na tela do iPhone", "As notificações só funcionam com o app instalado.", [
    ["Abra esta página no ", "Safari", "."], ["Toque em ", "Compartilhar", " (o quadrado com a seta para cima)."],
    ["Toque em ", "Adicionar à Tela de Início", " e depois em ", "Adicionar", "."], ["Abra o ", "CariocaBot", " pelo ícone novo."]]);
  if (!("PushManager" in window) || !("Notification" in window)) return guia("Atualize o iPhone", "As notificações precisam do iOS 16.4 ou mais novo. Veja em Ajustes, Geral, Atualização de Software.");
  if (Notification.permission === "denied") return guia("As notificações estão bloqueadas", "Libere e depois volte aqui.", [
    ["Abra os ", "Ajustes", " do iPhone."], ["Toque em ", "Notificações", " e depois em ", "CariocaBot", "."], ["Ligue ", "Permitir Notificações", "."]]);
  if (Notification.permission !== "granted") return guia("Ative as notificações", "Aposta feita, green, red e a parcial do dia chegam direto na tela do iPhone.", [], "Ativar notificações", ativar);
  const i = await (await navigator.serviceWorker.ready).pushManager.getSubscription() || await inscrever();
  if (i.endpoint === await lerEstado("ligado") && !refazer) return;
  guia("Ligue ao computador", "Falta só um passo, e é uma vez só.", [
    ["Toque em ", "Copiar código", "."], ["Abra no Telegram a conversa com o ", "seu bot do CariocaBot", "."],
    ["Cole e envie. A primeira notificação chega em segundos."]], "Copiar código", async () => {
    await navigator.clipboard.writeText(codigo(i));
    $("recado").textContent = "Copiado! Agora cole na conversa do seu bot e envie. Não mande para mais ninguém.";
  });
}
async function mostrarPainel() {
  const avisos = await lerAvisos(), p = avisos.find(a => a.parcial)?.parcial;
  $("painel").hidden = !p;
  if (!p) return;
  const atual = p.dia === dia(Date.now());
  $("p-dia").textContent = atual ? "Parcial de hoje" : `Última parcial: ${nomeDoDia(p.dia).toLowerCase()}`;
  $("p-lucro").textContent = reais(p.lucro, true); $("p-lucro").className = p.lucro > 0 ? "verde" : p.lucro < 0 ? "vermelho" : "";
  $("p-green").textContent = p.green; $("p-red").textContent = p.red; $("p-abertas").textContent = p.abertas;
  $("p-saldo").textContent = `Saldo fictício: ${reais(p.saldo)}`;
  const perfis = p.perfis || [];  // só vem quando há mais de um
  $("perfis").hidden = !perfis.length;
  $("p-perfis").replaceChildren(...perfis.map(x => el("div", "por", el("span", "", x.nome, el("small", "", `${x.green} green, ${x.red} red · saldo ${reais(x.saldo)}`)),
    el("b", x.lucro > 0 ? "verde" : x.lucro < 0 ? "vermelho" : "", reais(x.lucro, true)))));
  const dias = Map.groupBy ? Map.groupBy(avisos, a => dia(a.quando * 1000)) : avisos.reduce((m, a) => { const d = dia(a.quando * 1000); return m.set(d, [...(m.get(d) || []), a]); }, new Map());
  $("avisos").replaceChildren(...[...dias].flatMap(([d, itens]) => [el("h2", "", nomeDoDia(d)), el("section", "caixa lista", ...itens.map(a =>
    el("article", "aviso", el("b", a.tipo === "green" ? "verde" : a.tipo === "red" ? "vermelho" : "", a.titulo),
      el("time", "", new Date(a.quando * 1000).toLocaleTimeString("pt-BR", {...BRASILIA, hour: "2-digit", minute: "2-digit"})), el("p", "", a.texto))))]));
}
async function mostrar() {
  $("guia").hidden = true;
  try { await mostrarPainel(); } catch { $("painel").hidden = true; }
  atualizarVivos();
  mostrarResultados().catch(() => {});
  try { await mostrarGuia(); } catch { guia("Não consegui preparar os avisos", "Confira a internet, feche o app e abra de novo."); }
}

$("outro").onclick = async () => { refazer = true; await mostrar(); scrollTo({top: 0, behavior: "smooth"}); };
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js", {updateViaCache: "none"}).catch(() => {});
  navigator.serviceWorker.addEventListener("message", () => { refazer = false; mostrar(); });
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && $("recado").textContent === "") mostrar(); });
addEventListener("DOMContentLoaded", mostrar);  // espera o aovivo.js
