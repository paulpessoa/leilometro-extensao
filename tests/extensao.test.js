const test = require("node:test")
const assert = require("node:assert")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const calc = require("../lib/calc.js")
const prompt = require("../lib/prompt.js")

const raiz = path.join(__dirname, "..")
const ler = (f) => fs.readFileSync(path.join(raiz, f), "utf8")
const manifest = JSON.parse(ler("manifest.json"))
const UUID = "11111111-2222-3333-4444-555555555555"

// chrome.storage em memória
function area(dados = {}) {
  return {
    dados,
    get: async (k) => (k == null ? { ...dados } : k in dados ? { [k]: dados[k] } : {}),
    set: async (o) => void Object.assign(dados, o),
    remove: async (k) => void [].concat(k).forEach((x) => delete dados[x])
  }
}

// Carrega os scripts da extensão num contexto isolado, como o service worker faz
function carregar(arquivos, { local = {}, sync = {}, extra = {} } = {}) {
  const evento = () => {
    const ouvintes = []
    return { ouvintes, addListener: (f) => ouvintes.push(f) }
  }
  const chrome = {
    storage: { local: area(local), sync: area(sync), onChanged: evento() },
    permissions: { contains: async () => false, onAdded: evento(), onRemoved: evento() },
    scripting: { getRegisteredContentScripts: async () => [] },
    runtime: {
      onInstalled: evento(),
      onStartup: evento(),
      onMessage: evento(),
      onMessageExternal: evento(),
      getURL: (p) => p,
      getManifest: () => manifest
    },
    notifications: { criadas: [], create: (id, o) => chrome.notifications.criadas.push(o), onClicked: evento() },
    alarms: { onAlarm: evento(), getAll: async () => [], clear: async () => {}, create: () => {} }
  }
  const ctx = vm.createContext({ chrome, console, setTimeout, clearTimeout, ...extra })
  ctx.importScripts = (...fs_) => fs_.forEach((f) => vm.runInContext(ler(f), ctx, { filename: f }))
  ctx.importScripts(...arquivos)
  return { ctx, chrome, LM: ctx.LM }
}

// "scripting" não gera aviso no Chrome; host novo obrigatório geraria e desativaria a
// extensão de quem já instalou. Por isso os outros leiloeiros são opcionais.
test("manifest: nenhuma permissão obrigatória com aviso novo em relação à 1.1.0 publicada", () => {
  assert.deepStrictEqual(manifest.permissions, ["storage", "notifications", "alarms", "scripting"])
  assert.deepStrictEqual(manifest.host_permissions, ["*://*.leilo.com.br/*"])
  assert.deepStrictEqual(manifest.optional_host_permissions, [
    "https://*.copart.com.br/*",
    "https://*.vipleiloes.com.br/*",
    "https://*.guariglialeiloes.com.br/*",
    "https://*.sodresantoro.com.br/*",
    "https://*.freitasleiloeiro.com.br/*",
    "https://api.openai.com/*",
    "https://generativelanguage.googleapis.com/*"
  ])
})

test("manifest: arquivos citados existem e a descrição cabe na loja", () => {
  const citados = [
    manifest.background.service_worker,
    manifest.action.default_popup,
    manifest.options_ui.page,
    ...Object.values(manifest.icons),
    ...manifest.content_scripts.flatMap((c) => [...c.js, ...c.css])
  ]
  for (const f of citados) assert.ok(fs.existsSync(path.join(raiz, f)), f)
  assert.ok(manifest.description.length <= 132)
  assert.ok(!manifest.name.includes("—"))
})

test("nenhum recurso de terceiros é carregado por CSS ou HTML", () => {
  for (const f of ["styles.css", "ui/pages.css", "popup/popup.html"]) assert.doesNotMatch(ler(f), /fonts\.googleapis/)
})

test("anotações do usuário nunca vão na URL do chat", () => {
  const semNotas = prompt.perguntaExterna("chatgpt", "riscos", { veiculo: { modelo: "Onix" } })
  assert.ok(semNotas.preenchida)
  for (const contexto of [{ anotacoesDoUsuario: "segredo" }, { lotes: [{ id: "a", anotacoes: "segredo" }] }]) {
    const p = prompt.perguntaExterna("claude", "riscos", contexto)
    assert.strictEqual(p.url, "https://claude.ai/new")
    assert.strictEqual(p.preenchida, false)
    assert.match(p.texto, /segredo/)
  }
  assert.strictEqual(prompt.perguntaExterna("gemini", "riscos", {}).preenchida, false)
})

test("configuração de IA antiga ou desconhecida cai no modo sem chave", async () => {
  for (const [lm_ai, modo, externo] of [
    [undefined, "externo", true],
    [{ modo: "leilometro" }, "externo", true],
    [{ chave: "chave-de-teste" }, "chave", true]
  ]) {
    const { LM } = carregar(["lib/util.js", "lib/calc.js", "lib/storage.js", "lib/prompt.js", "lib/ai.js"], {
      local: lm_ai ? { lm_ai } : {}
    })
    const st = await LM.ai.status()
    assert.strictEqual(st.modo, modo)
    assert.strictEqual(st.externo, externo)
  }
})

test("importar backup descarta ids, endereços, números e configurações inválidos", async () => {
  const { LM, chrome } = carregar(["lib/util.js", "lib/calc.js", "lib/storage.js"])
  const n = await LM.storage.importar({
    app: "leilometro",
    config: { margemRevenda: 0.2, volume: "alto", chaveEstranha: 1 },
    lotes: [
      { id: "null" },
      { id: '"><img>' },
      {
        id: UUID,
        url: "javascript:alert(1)",
        snapshot: { modelo: "Onix", ano: "<b>", lance: 30000 },
        live: { historico: [{ t: 1, v: 2 }, { t: "x", v: 2 }], alertas: "nada" }
      }
    ]
  })
  assert.strictEqual(n, 1)
  const lot = chrome.storage.local.dados[`lot:${UUID}`]
  assert.strictEqual(lot.url, null)
  assert.strictEqual(lot.snapshot.ano, null)
  assert.strictEqual(lot.snapshot.lance, 30000)
  assert.strictEqual(lot.live.historico.length, 1)
  assert.strictEqual(lot.live.alertas.length, 0)
  assert.deepStrictEqual(chrome.storage.sync.dados, { margemRevenda: 0.2 })
})

test("backup exportado volta igual", async () => {
  const origem = carregar(["lib/util.js", "lib/calc.js", "lib/storage.js"])
  await origem.LM.storage.saveLot(UUID, {
    url: `https://leilo.com.br/lote/${UUID}/`,
    snapshot: { modelo: "Onix", lance: 100, km: null, temVideo: false },
    user: { notas: "ok", tetoLance: 200 }
  })
  const backup = JSON.parse(JSON.stringify(await origem.LM.storage.exportar()))
  const destino = carregar(["lib/util.js", "lib/calc.js", "lib/storage.js"])
  await destino.LM.storage.importar(backup)
  const lot = await destino.LM.storage.getLot(UUID)
  assert.strictEqual(lot.url, `https://leilo.com.br/lote/${UUID}/`)
  assert.strictEqual(lot.snapshot.temVideo, false)
  assert.strictEqual(lot.user.notas, "ok")
})

test("leitura pela página não apaga o que a API informou", () => {
  const salvo = { modelo: "Onix", km: 50000, lance: 100, fonte: "API" }
  const m = calc.mesclarSnapshot(salvo, { modelo: null, km: null, lance: 120, fonte: "Página" })
  assert.deepStrictEqual([m.modelo, m.km, m.lance], ["Onix", 50000, 120])
  assert.strictEqual(calc.mesclarSnapshot(salvo, { km: null, fonte: "API" }).km, null)
})

test("lembrete atrasado de lote já encerrado não notifica", async () => {
  for (const [falta, esperado] of [[-3600000, 0], [5 * 60000, 1]]) {
    const { chrome } = carregar(["background.js"], {
      local: { [`lot:${UUID}`]: { id: UUID, favorito: true, snapshot: { modelo: "Onix", dataFim: Date.now() + falta } } },
      extra: { fetch: async () => ({ ok: false }), URL, AbortController }
    })
    await chrome.alarms.onAlarm.ouvintes[0]({ name: `lembrete|${UUID}` })
    assert.strictEqual(chrome.notifications.criadas.length, esperado)
  }
})
