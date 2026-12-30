"use strict";
// Memória do aparelho, usada pela página e pelo sw.js. Nada daqui sai do iPhone.
const MAXIMO = 300, FICAM = ["green", "red", "devolvida"];  // o limite vale para cada grupo: os resultados não saem por causa dos outros avisos
function banco() {
  return new Promise((sim, nao) => {
    const p = indexedDB.open("cariocabot", 1);
    p.onupgradeneeded = () => { p.result.createObjectStore("avisos", {keyPath: "id"}).createIndex("quando", "quando"); p.result.createObjectStore("estado"); };
    p.onsuccess = () => sim(p.result);
    p.onerror = () => nao(p.error);
  });
}
async function usar(gaveta, modo, acao) {
  const b = await banco();
  try {
    return await new Promise((sim, nao) => {
      const t = b.transaction(gaveta, modo), pedido = acao(t.objectStore(gaveta));
      t.oncomplete = () => sim(pedido?.result);
      t.onerror = t.onabort = () => nao(t.error);
    });
  } finally { b.close(); }
}
const lerAvisos = async () => (await usar("avisos", "readonly", g => g.getAll())).sort((a, b) => b.quando - a.quando);
const lerEstado = nome => usar("estado", "readonly", g => g.get(nome));
const guardarEstado = (nome, valor) => usar("estado", "readwrite", g => g.put(valor, nome));
async function guardarAviso(aviso) {
  await usar("avisos", "readwrite", g => g.put(aviso));
  const todos = await lerAvisos(), final = a => FICAM.includes(a.tipo);
  const velhos = [...todos.filter(final).slice(MAXIMO), ...todos.filter(a => !final(a)).slice(MAXIMO)];
  if (velhos.length) await usar("avisos", "readwrite", g => { velhos.forEach(v => g.delete(v.id)); });
}
