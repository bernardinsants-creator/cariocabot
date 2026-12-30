"use strict";
// Aba Ao vivo. Os jogos e as apostas vieram do computador, dentro dos avisos; o placar vem da ESPN, só pelo número do jogo.
const ESPN = "https://site.api.espn.com/apis/site/v2/sports/", LER_MS = 30000, PERTO_S = 36 * 3600, SOME_S = 6 * 3600, LIGAS = ["basketball/nba", "soccer/all", "football/nfl"];
const placares = new Map();  // número do jogo -> {estado, tempo, pontos, jogadores, em}
let meusJogos = [], jogosFora = 0, listaDe = 0, lendo = false, aba = "avisos";

async function abrirJogos(pacote) {
  const bytes = Uint8Array.from(atob(pacote), c => c.charCodeAt(0));
  return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text());
}
async function carregarJogos() {
  const a = (await lerAvisos()).find(x => typeof x.jogos === "string");
  meusJogos = a ? await abrirJogos(a.jogos) : []; jogosFora = a?.jogos_fora || 0; listaDe = a?.quando || 0;
}

// ---------- leitura da ESPN ----------
const nomeSimples = t => t.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[.'’`]/g, "").replace(/[^a-z0-9 ]/g, " ")
  .split(/\s+/).filter(p => p && !["jr", "sr", "ii", "iii", "iv"].includes(p)).join(" ");
const NUMEROS = {points: "pontos", rebounds: "rebotes", assists: "assistencias", steals: "roubos", blocks: "tocos", "threePointFieldGoalsMade-threePointFieldGoalsAttempted": "triplos"};
function lerJogadores(resumo) {
  const todos = new Map();
  for (const time of resumo.boxscore?.players || []) for (const tabela of time.statistics || []) for (const a of tabela.athletes || []) {
    const nome = nomeSimples(a.athlete.displayName), s = Object.fromEntries(tabela.keys.map((k, i) => [k, a.stats?.[i]]));
    const dados = a.stats?.length && !a.didNotPlay ? Object.fromEntries(Object.entries(NUMEROS).map(([k, nosso]) => [nosso, parseInt(s[k]) || 0])) : null;
    if (dados) dados.minutos = parseInt(s.minutes) || 0;
    todos.set(nome, todos.has(nome) ? "repetido" : dados);
  }
  return todos;
}
function lerTempo(st, esporte) {
  const nome = st.type.name, parte = st.period || 0, relogio = st.displayClock || "";
  if (st.type.state === "pre") return "Ainda não começou";
  if (st.type.state === "post") return ({STATUS_POSTPONED: "Adiado", STATUS_CANCELED: "Cancelado", STATUS_ABANDONED: "Abandonado", STATUS_SUSPENDED: "Suspenso"})[nome] || "Encerrado";
  if (nome === "STATUS_HALFTIME") return "Intervalo";
  if (esporte === "soccer/all") return relogio || "Ao vivo";
  if (nome === "STATUS_END_PERIOD") return `Fim do ${parte}º quarto`;
  return [parte > 4 ? "Prorrogação" : `${parte}º quarto`, relogio && `faltam ${relogio}`].filter(Boolean).join(" · ");
}
async function lerJogo(j) {
  const nba = j.f === "basketball/nba", r = await fetch(ESPN + j.f + (nba ? "/summary?event=" : "/scoreboard/") + encodeURIComponent(j.i), {credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(15000)});
  if (!r.ok) throw new Error(r.status);
  const d = await r.json(), jogo = nba ? d.header.competitions[0] : d.competitions[0], st = nba ? jogo.status : d.status || jogo.status;
  const lado = q => { const v = parseInt(jogo.competitors.find(c => c.homeAway === q)?.score); return Number.isNaN(v) ? null : v; };
  const pontos = [lado("home"), lado("away")];
  placares.set(j.i, {estado: st.type.state, tempo: lerTempo(st, j.f), pontos: st.type.state === "pre" ? [null, null] : j.x ? pontos.reverse() : pontos, jogadores: nba ? lerJogadores(d) : null, em: Date.now()});
}
async function lerPlacares() {
  if (lendo || document.hidden || !["aovivo", "campeonatos"].includes(aba)) return;
  lendo = true;
  const agora = Date.now() / 1000;
  await Promise.allSettled(meusJogos.filter(j => j.i && LIGAS.includes(j.f) && j.h <= agora && agora < j.h + SOME_S && placares.get(j.i)?.estado !== "post").map(j => lerJogo(j).then(desenharVivos)));
  lendo = false;
  desenharVivos();
}

// ---------- quanto falta ----------
function acharJogador(mapa, nome) {
  if (mapa.has(nome)) return mapa.get(nome);
  const fim = nome.split(" ").at(-1), iguais = [...mapa.keys()].filter(n => n.split(" ").at(-1) === fim && n[0] === nome[0]);
  return iguais.length === 1 ? mapa.get(iguais[0]) : undefined;
}
const virgula = n => String(n).replace(".", ",");
/** {texto, cor, parte}: só para acompanhar. Quem dá o resultado é o robô, no fim do jogo. */
function andamento(a, p) {
  if (!p || p.estado === "pre") return null;
  const fim = p.estado === "post";
  if (fim && p.tempo !== "Encerrado") return null;
  let atual, extra = "";
  if (a.j) {
    const d = p.jogadores && acharJogador(p.jogadores, a.j);
    if (d === "repetido" || !p.jogadores?.size) return null;
    if (!d) return {texto: fim ? "Não jogou" : "Ainda não entrou em quadra", cor: "", parte: 0};
    extra = fim ? "" : ` · ${d.minutos} min em quadra`;
    if (a.dd) {
      const cinco = ["pontos", "rebotes", "assistencias", "roubos", "tocos"], fez = cinco.filter(k => d[k] >= 10).length >= a.dd, quer = a.l === "sim";
      const texto = `${d.pontos} pontos, ${d.rebotes} rebotes, ${d.assistencias} assistências`;
      return {texto: texto + extra, cor: fez ? (quer ? "verde" : "vermelho") : fim ? (quer ? "vermelho" : "verde") : "", parte: null};
    }
    atual = a.k.reduce((s, k) => s + d[k], 0);
  } else if (a.g) {
    if (p.pontos.includes(null)) return null;
    atual = a.g === "total" ? p.pontos[0] + p.pontos[1] : p.pontos[a.g === "casa" ? 0 : 1];
  } else return null;
  const passou = atual > a.n, mais = a.l === "mais", conta = `${atual} de ${virgula(a.n)}`, parte = Math.min(1, atual / a.n);
  if (passou) return {texto: `${conta} · ${mais ? "bateu" : "passou da linha"}`, cor: mais ? "verde" : "vermelho", parte: 1};
  if (atual === a.n && fim) return {texto: `${conta} · deu igual à linha`, cor: "", parte: 1};
  if (fim) return {texto: `${conta} · ${mais ? "não bateu" : "bateu"}`, cor: mais ? "vermelho" : "verde", parte};
  const falta = Math.floor(a.n) + 1 - atual;
  return {texto: (mais ? `${conta} · falta${falta > 1 ? "m" : ""} ${falta}` : `${conta} · não pode passar`) + extra, cor: "", parte};
}

// ---------- tela ----------
const horaDe = t => new Date(t * 1000).toLocaleTimeString("pt-BR", {...BRASILIA, hour: "2-digit", minute: "2-digit"});
function cartaoVivo(j, agora) {
  const p = placares.get(j.i), rola = p?.estado === "in", comecou = j.h <= agora;
  const quando = (dia(j.h * 1000) === dia(Date.now()) ? "Hoje" : dia(j.h * 1000) === dia(Date.now() + 864e5) ? "Amanhã" : nomeDoDia(dia(j.h * 1000))) + `, ${horaDe(j.h)}`;
  const situacao = agora >= j.h + SOME_S ? `${quando} · esperando o resultado` : !comecou ? quando : p ? p.tempo : j.i ? "Procurando o placar" : "Sem placar deste jogo";
  const time = i => el("div", "time", el("span", "", j.t[i]), comecou ? el("b", "", p?.pontos[i] == null ? "–" : String(p.pontos[i])) : "");
  return el("article", "caixa jogo", el("div", "topo-j", el("span", rola ? "agora" : "", situacao), el("small", "", `${reais(j.a.reduce((s, a) => s + a.v, 0))} em jogo`)),
    time(0), j.t[1] ? time(1) : "",
    el("div", "feitas", ...j.a.map(a => {
      const s = andamento(a, p), barra = el("i"), trilho = el("div", `trilho ${s?.cor || ""}`, barra);
      barra.style.width = `${Math.round((s?.parte || 0) * 100)}%`;
      return el("div", "feita", el("b", "", a.s), el("small", "", `${a.m} · ${a.c.join(", ")}`), ...(s ? [...(s.parte == null ? [] : [trilho]), el("span", `quanto ${s.cor}`, s.texto)] : []),
        el("small", "", `${reais(a.v)} · volta ${reais(a.r)}`));
    })));
}
function desenharVivos() {
  const agora = Date.now() / 1000, vale = meusJogos.filter(j => agora < j.h + SOME_S && j.h < agora + PERTO_S), longe = jogosFora + meusJogos.filter(j => j.h >= agora + PERTO_S).length, acabou = j => placares.get(j.i)?.estado === "post";
  const rolando = vale.filter(j => j.h <= agora && !acabou(j)), depois = vale.filter(j => j.h > agora), fim = vale.filter(j => j.h <= agora && acabou(j));
  $("conta").textContent = rolando.length || ""; $("conta").hidden = !rolando.length;
  if (aba === "campeonatos") return desenharCampeonatos(agora);
  if (aba !== "aovivo") return;
  const parte = (titulo, jogos) => jogos.length ? [el("h2", "", titulo), ...jogos.map(j => cartaoVivo(j, agora))] : [];
  const lidos = [...placares.values()].map(p => p.em), velho = rolando.some(j => j.i && Date.now() - (placares.get(j.i)?.em || 0) > 9e4);
  $("vivos").replaceChildren(
    ...(vale.length ? [] : [el("section", "caixa", el("p", "", listaDe ? "Nenhuma aposta em aberto nos próximos jogos." : "Os jogos aparecem aqui quando chegar o próximo aviso do computador."))]),
    ...parte("Rolando agora", rolando), ...parte("Acabaram, esperando o resultado", fim), ...parte("Começam depois", depois),
    ...(longe ? [el("p", "rodape", `E mais ${longe} jogo${longe > 1 ? "s" : ""} depois desses.`)] : []),
    ...(listaDe ? [el("p", "rodape", `${rolando.length && velho && !lendo ? "Placar parado: confira a internet. " : lidos.length ? `Placar lido às ${horaDe(Math.max(...lidos) / 1000)}. ` : ""}Apostas até ${horaDe(listaDe)}. O resultado oficial é o do robô.`)] : []));
}
async function atualizarVivos() {
  try { await carregarJogos(); } catch { meusJogos = []; listaDe = 0; }
  desenharVivos();
  await lerPlacares();
}
function trocarAba(nova) {
  aba = nova;
  $("tela-avisos").hidden = nova !== "avisos"; $("vivos").hidden = nova !== "aovivo"; $("campeonatos").hidden = nova !== "campeonatos"; $("resultados").hidden = nova !== "resultados";
  for (const b of document.querySelectorAll("nav button")) b.toggleAttribute("aria-current", b.dataset.aba === nova);
  scrollTo(0, 0);
  if (nova === "aovivo" || nova === "campeonatos") atualizarVivos();
  if (nova === "resultados") mostrarResultados();
}
for (const b of document.querySelectorAll("nav button")) b.onclick = () => trocarAba(b.dataset.aba);
setInterval(lerPlacares, LER_MS);
