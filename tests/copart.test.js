const test = require("node:test")
const assert = require("node:assert")
const fs = require("node:fs")
const path = require("node:path")
const { lerHtml } = require("./apoio/mini-dom.js")
const copart = require("../lib/copart.js")
const calc = require("../lib/calc.js")
const sites = require("../lib/sites.js")

const raiz = path.join(__dirname, "..")
const amostra = (nome) => lerHtml(fs.readFileSync(path.join(__dirname, "amostras", `${nome}.html`), "utf8"))
const ler = (nome) => copart.snapshotDaPagina(amostra(nome))
const conferir = (s, esperado) => {
  for (const [k, v] of Object.entries(esperado)) assert.deepStrictEqual(s[k], v, k)
}

test("lote de leilão: lê todos os campos da tela", () => {
  const s = ler("copart-leilao")
  conferir(s, {
    modelo: "Renault Duster Intense Plus 1.6 16V SCe",
    ano: 2025,
    anoFabricacao: 2024,
    km: null,
    combustivel: "Flex",
    categoria: "SUV Pequenos",
    condicao: "FINANCIAMENTO",
    funcionamento: "Motor dá partida e engrena",
    monta: "Não Aplicável",
    documento: "Normal",
    tipoChassi: "Normal",
    possuiChave: true,
    blindado: false,
    ipva: "IPVA 2026 PAGO",
    fipeScraped: 97049,
    lance: 53100,
    temLance: true,
    incremento: 500,
    local: "EUSÉBIO - CE",
    dataFim: Date.UTC(2026, 11, 30, 14, 0),
    dataTipo: "inicio",
    tipoVenda: "leilao",
    qtdFotos: 10,
    fotosParcial: true,
    numeroLote: 1083808
  })
  assert.ok(copart.leituraSuficiente(s))
  assert.deepStrictEqual(
    copart.camposLidos(s).filter((c) => c.valor == null).map((c) => c.rotulo),
    ["Quilometragem"]
  )
})

test("Copart Select: outro layout, preço fixo, KM e nenhuma taxa", () => {
  const s = ler("copart-select")
  conferir(s, {
    modelo: "Chevrolet Onix 1.0 1.0 12v Ecotec",
    ano: 2022,
    km: 83919,
    condicao: "Financiamento",
    funcionamento: "Motor dá partida e engrena",
    documento: "Normal",
    comitente: "Banco exemplo s.a.",
    ipva: "IPVA 2026 Pago",
    laudo: "Disponível",
    fipeScraped: null,
    lance: 56442,
    tipoVenda: "direta",
    local: "Eusébio - CE",
    comissaoPage: 0,
    taxasLeilao: 0,
    qtdFotos: 11,
    fotosParcial: false,
    numeroLote: 1196130
  })
  const { calc: c } = calc.analisar(s, {}, {})
  assert.strictEqual(c.custoArremate, 56442)
  assert.match(calc.sinaisDeAtencao(s).map((x) => x.detalhe).join(), /longarina/)
})

test("venda futura: sem lance nem data, com sinais de risco", () => {
  const s = ler("copart-venda-futura")
  conferir(s, { lance: null, dataFim: null, tipoVenda: "futura", complemento: null, comitente: null, fipeScraped: 65740 })
  const ids = calc.sinaisDeAtencao(s).map((x) => x.id)
  for (const id of ["monta-aguardando", "condicao", "funcionamento", "documento", "venda-futura"]) assert.ok(ids.includes(id), id)
})

test("nada da conta nem do que o usuário digitou entra na leitura", () => {
  const tudo = JSON.stringify(["copart-leilao", "copart-select", "copart-venda-futura"].map(ler))
  assert.doesNotMatch(tudo, /Fulano|000000|61000|9XXXXX/)
})

test("layout trocado: a leitura por rótulo continua valendo", () => {
  const formatos = [
    (l, v) => `<tr><th>${l}</th><td>${v}</td></tr>`,
    (l, v) => `<p><strong>${l}:</strong> ${v}</p>`,
    (l, v) => `<div><div><span><b>${l}:</b></span></div><div><em>${v}</em></div></div>`
  ]
  for (const f of formatos) {
    const s = copart.snapshotDaPagina(
      lerHtml(`<div>${f("Lance Atual", "R$ 1.234,56 BRL")}${f("Complemento", "")}${f("Valor FIPE", "R$ 9.000 BRL")}${f("Pátio Veículo", "RECIFE - PE")}</div>`)
    )
    conferir(s, { lance: 1234.56, complemento: null, fipeScraped: 9000, local: "RECIFE - PE" })
  }
})

test("página irreconhecível: leitura insuficiente e tudo como não encontrado", () => {
  const s = copart.snapshotDaPagina(lerHtml("<main><h1>Nova Copart</h1><p>Lance: 10</p></main>"))
  assert.strictEqual(copart.leituraSuficiente(s), false)
  assert.ok(copart.camposLidos(s).every((c) => c.valor == null))
})

test("lance e taxas digitados salvam o cálculo quando a leitura falha", () => {
  const { calc: c, params: p } = calc.analisar({}, { lance: 10000, fipe: 30000, taxasLeilao: 1200, custoTransporte: 500 }, {})
  assert.strictEqual(p.taxasOrigem, "editado")
  assert.strictEqual(c.custoArremate, 10000 + 500 + 1200)
  assert.strictEqual(c.custosPos, 2500 + 800 + 1200 + 500)
  // a página ganha do que foi digitado
  assert.strictEqual(calc.analisar({ lance: 12000 }, { lance: 10000 }, {}).calc.lance, 12000)
})

test("taxas: tabela por pátio e porte; na dúvida, não inventa", () => {
  const t = (patio, categoria, comitente) => copart.estimarTaxas({ patio, categoria, comitente })?.taxasLeilao ?? null
  assert.strictEqual(t("EUSÉBIO - CE", "SUV Pequenos"), 1250)
  assert.strictEqual(t("RECIFE - PE", "Automóveis"), 1350)
  assert.strictEqual(t("MANAUS - AM", "Automóveis"), 1200)
  assert.strictEqual(t("CURITIBA - PR", "SUV Grandes"), 3050)
  assert.strictEqual(t("RECIFE - PE", "Motocicletas"), 500)
  assert.strictEqual(t("RECIFE - PE", "Automóveis", "TOKIO MARINE SEGURADORA S/A"), 1600)
  assert.strictEqual(t("RECIFE - PE", "Automóveis", "BANCO SANTANDER"), null)
  assert.strictEqual(t("PÁTIO NOVO - RJ", "Automóveis"), null)
  assert.strictEqual(t("RECIFE - PE", "Categoria nova"), null)
})

test("lance máximo do Duster com os números da tela", () => {
  const s = ler("copart-leilao")
  const { calc: c, params: p } = calc.analisar(s, { custoTransporte: 0 }, {})
  assert.strictEqual(p.taxasOrigem, "tabela")
  assert.strictEqual(c.custoArremate, 53100 * 1.05 + 1250)
  // (97.049 × 85% − 1.250 − 4.500) ÷ 1,05
  assert.strictEqual(Math.round(c.precoLimite), Math.round((97049 * 0.85 - 1250 - 4500) / 1.05))
  const comFrete = calc.analisar(s, { custoTransporte: 1050 }, {}).calc
  assert.strictEqual(Math.round(c.precoLimite - comFrete.precoLimite), 1000)
})

test("datas: respeita o fuso escrito na tela", () => {
  const h = (t) => new Date(copart.dataHora(t)).toISOString().slice(0, 16)
  assert.strictEqual(h("Quarta | 30.12.2026 | 14:00 UTC"), "2026-12-30T14:00")
  assert.strictEqual(h("Quarta | 30.12.2026 | 11:00 BRT"), "2026-12-30T14:00")
  assert.strictEqual(h("Quarta | 30.12.2026 | 11:00 -03"), "2026-12-30T14:00")
  assert.strictEqual(h("Quarta | 30.12.2026 | 11:00 GMT-3 Adicionar ao Calendário"), "2026-12-30T14:00")
  assert.strictEqual(copart.dataHora("30.12.2026 11:00 Adicionar"), new Date(2026, 11, 30, 11, 0).getTime())
  assert.strictEqual(copart.dataHora("Venda Futura"), null)
})

test("registro dos sites: mesmos scripts do manifest, só com outra leitura, e arquivos existem", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(raiz, "manifest.json"), "utf8"))
  for (const id of Object.keys(sites.SITES)) {
    const r = sites.registro(id, manifest)
    assert.ok(!r.js.includes("content/scrape.js"))
    assert.strictEqual(r.js.length, manifest.content_scripts[0].js.length + 3)
    const ordem = ["lib/api.js", "lib/leitura.js", "lib/copart.js", "lib/leiloeiros.js", "content/scrape-tela.js", "content/panel.js"].map((f) => r.js.indexOf(f))
    assert.deepStrictEqual(ordem, [...ordem].sort((a, b) => a - b))
    for (const f of r.js) assert.ok(fs.existsSync(path.join(raiz, f)), f)
    assert.ok(sites.SITES[id].origens.every((o) => manifest.optional_host_permissions.includes(o)))
  }
})

test("site fora do manifest (pacote da loja) não aparece nem é registrado", () => {
  assert.deepStrictEqual(sites.disponiveis({ optional_host_permissions: ["https://*.vipleiloes.com.br/*"] }), ["vip"])
  assert.deepStrictEqual(sites.disponiveis({}), [])
})

test("sincronizar acompanha a permissão: liga, atualiza e desliga", async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(raiz, "manifest.json"), "utf8"))
  const reg = new Map()
  const chamadas = []
  let permitido = true
  globalThis.chrome = {
    runtime: { getManifest: () => manifest },
    permissions: { contains: async ({ origins }) => permitido && origins[0].includes("copart") },
    scripting: {
      getRegisteredContentScripts: async ({ ids }) => ids.filter((i) => reg.has(i)).map((i) => reg.get(i)),
      registerContentScripts: async ([d]) => (chamadas.push("liga"), reg.set(d.id, d)),
      updateContentScripts: async ([d]) => (chamadas.push("atualiza"), reg.set(d.id, d)),
      unregisterContentScripts: async ({ ids }) => (chamadas.push("desliga"), ids.forEach((i) => reg.delete(i)))
    }
  }
  try {
    await sites.sincronizar()
    await sites.sincronizar()
    permitido = false
    await sites.sincronizar()
    await sites.sincronizar()
  } finally {
    delete globalThis.chrome
  }
  assert.deepStrictEqual(chamadas, ["liga", "atualiza", "desliga"])
})
