"use strict";
// Aba Resultados: green, red e devolvida, tirados dos avisos guardados neste aparelho.
const FINAIS = {green: ["Green", "verde"], red: ["Red", "vermelho"], devolvida: ["Devolvida", ""]};
let filtro = "todos";

function lerResultado(a) {
  const linhas = a.texto.split("\n").filter(l => !l.startsWith("Parcial do dia"));
  const valor = (a.tipo === "green" ? linhas.shift() : a.titulo).match(/[+-]?R\$\s?[\d.,]+/)?.[0] || "";
  const [selecao = "", mercado = "", onde = "", quem = ""] = linhas;
  return {tipo: a.tipo, quando: a.quando, valor, selecao, mercado, onde, quem};
}
/** Um grupo por dia. O total vem da última parcial do robô naquele dia, que conta tudo, até o que o iPhone não recebeu. */
function porDia(avisos) {
  const dias = new Map();
  for (const a of avisos) {  // do mais novo para o mais velho
    const d = dia(a.quando * 1000);
    if (!dias.has(d)) dias.set(d, {parcial: null, itens: []});
    const g = dias.get(d);
    if (!g.parcial && a.parcial?.dia === d) g.parcial = a.parcial;
    if (FINAIS[a.tipo]) g.itens.push(lerResultado(a));
  }
  return [...dias].filter(([, g]) => g.itens.length);
}
async function mostrarResultados() {
  if (aba !== "resultados") return;
  const dias = porDia(await lerAvisos()), botoes = [["todos", "Todos"], ["green", "Green"], ["red", "Red"]].map(([id, nome]) => {
    const b = el("button", "", nome); b.setAttribute("aria-pressed", filtro === id); b.onclick = () => { filtro = id; mostrarResultados(); }; return b;
  });
  const blocos = dias.flatMap(([d, {parcial: p, itens}]) => {
    const mostra = itens.filter(r => filtro === "todos" || r.tipo === filtro);
    return [el("h2", "", nomeDoDia(d)),
      ...(p ? [el("section", "caixa soma", el("strong", p.lucro > 0 ? "verde" : p.lucro < 0 ? "vermelho" : "", reais(p.lucro, true)), el("span", "", el("b", "verde", String(p.green)), " green"), el("span", "", el("b", "vermelho", String(p.red)), " red"))] : []),
      el("section", "caixa lista", ...(mostra.length ? mostra.map(r => el("article", `aviso final ${FINAIS[r.tipo][1]}`,
        el("b", "", r.selecao), el("b", `ganho ${FINAIS[r.tipo][1]}`, r.valor), el("p", "", [r.mercado, r.onde, r.quem].filter(Boolean).join("\n")),
        el("small", "", `${FINAIS[r.tipo][0]} às ${horaDe(r.quando)}`))) : [el("p", "nada", `Nenhum ${filtro} neste dia.`)]))];
  });
  $("resultados").replaceChildren(el("div", "filtro", ...botoes), ...(blocos.length ? blocos : [el("section", "caixa", el("p", "", "Os greens e reds aparecem aqui assim que as apostas forem encerradas."))]));
}
