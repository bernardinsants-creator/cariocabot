"use strict";
// Aba Campeonatos: todas as apostas abertas, separadas por campeonato. Usa a mesma lista de jogos e os mesmos placares da aba Ao vivo.
let ligaVista = "";
const quantas = jogos => jogos.reduce((s, j) => s + j.a.reduce((t, a) => t + a.c.length, 0), 0);  // a mesma aposta em duas casas conta duas
const somar = (jogos, campo) => jogos.reduce((s, j) => s + j.a.reduce((t, a) => t + a[campo], 0), 0);
const plural = (n, nome) => `${n} ${nome}${n === 1 ? "" : "s"}`;

function desenharCampeonatos(agora) {
  const ligas = new Map();
  for (const j of meusJogos) { const l = j.l || "Outros"; ligas.set(l, [...(ligas.get(l) || []), j]); }
  const todas = [...ligas].sort((a, b) => somar(b[1], "v") - somar(a[1], "v"));
  if (!ligas.has(ligaVista)) ligaVista = "";
  const vistas = todas.filter(([nome]) => !ligaVista || nome === ligaVista), jogos = vistas.flatMap(([, js]) => js);
  const botao = (id, nome, js) => { const b = el("button", "", `${nome} (${quantas(js)})`); b.setAttribute("aria-pressed", ligaVista === id); b.onclick = () => { ligaVista = id; desenharCampeonatos(Date.now() / 1000); }; return b; };
  $("campeonatos").replaceChildren(...(jogos.length ? [
    el("div", "filtro ligas", botao("", "Todos", meusJogos), ...todas.map(([nome, js]) => botao(nome, nome, js))),
    el("section", "caixa soma", el("strong", "", reais(somar(jogos, "v"))), el("span", "", `${plural(quantas(jogos), "aposta")} em ${plural(jogos.length, "jogo")}`), el("span", "verde", `pode voltar ${reais(somar(jogos, "r"))}`)),
    ...vistas.flatMap(([nome, js]) => [el("h2", "", `${nome} · ${plural(quantas(js), "aposta")}`), ...js.map(j => cartaoVivo(j, agora))]),
    ...(jogosFora ? [el("p", "rodape", `E mais ${plural(jogosFora, "jogo")} depois desses, que ainda não couberam no aviso.`)] : []),
    el("p", "rodape", `Apostas até ${horaDe(listaDe)}. A lista se atualiza a cada aviso que chega.`)]
    : [el("section", "caixa", el("p", "", listaDe ? "Nenhuma aposta em aberto agora." : "Os campeonatos aparecem aqui quando chegar o próximo aviso do computador."))]));
}
