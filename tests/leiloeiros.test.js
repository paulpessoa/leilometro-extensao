const test = require("node:test")
const assert = require("node:assert")
const fs = require("node:fs")
const path = require("node:path")
const { lerHtml } = require("./apoio/mini-dom.js")
const leiloeiros = require("../lib/leiloeiros.js")
const copart = require("../lib/copart.js")
const calc = require("../lib/calc.js")
const sites = require("../lib/sites.js")

const html = (nome) => fs.readFileSync(path.join(__dirname, "amostras", `${nome}.html`), "utf8")
const AGORA = Date.UTC(2026, 11, 26, 2, 42, 33)
const ler = (nome, trocas = []) =>
  leiloeiros[nome].snapshotDaPagina(lerHtml(trocas.reduce((h, [a, b]) => (assert.ok(h.includes(a), a), h.replace(a, b)), html(nome))), { agora: AGORA })
const conferir = (s, esperado) => {
  for (const [k, v] of Object.entries(esperado)) assert.deepStrictEqual(s[k], v, k)
}
const ids = (s) => calc.sinaisDeAtencao(s).map((x) => x.id)

test("VIP: ficha, lance inicial sem lances e data pela contagem regressiva", () => {
  const s = ler("vip")
  conferir(s, {
    modelo: "Peugeot Partner Furgao", ano: 2001, anoFabricacao: 2001, km: null, combustivel: "Gasolina", cambio: "Manual",
    condicao: "Patrimônio (Sucata Aproveitável)", funcionamento: "Não funcionava na entrada", possuiChave: false,
    lance: 300, temLance: false, qtdLances: 0, incremento: 300, local: "CANOAS - RS", qtdFotos: 21,
    comissaoPage: 0.05, taxasLeilao: null, encerrado: false, dataFim: Date.UTC(2026, 11, 26, 13, 0)
  })
  for (const id of ["sem-chave", "defeitos", "funcionamento", "taxas-ausentes"]) assert.ok(ids(s).includes(id), id)
  // a VIP não mostra as taxas: o painel precisa dizer que está usando o padrão
  assert.strictEqual(calc.analisar(s, {}, {}).params.taxasOrigem, "padrao")
})

test("VIP: com lances e com dias na contagem", () => {
  const s = ler("vip", [["<span>0</span>Lances", "<span>8</span>Lances"], ["<h2>R$ 300,00", "<h2>R$ 73.000,00"], ["10 h, 17 min", "2 dias, 10 h, 17 min"], ["Não informado", "28.952"]])
  conferir(s, { lance: 73000, temLance: true, qtdLances: 8, lanceMinimo: 300, km: 28952, dataFim: Date.UTC(2026, 11, 28, 13, 0) })
  assert.ok(ids(ler("vip", [["<span>Aberto para lances</span>", "<span>Leilão encerrado</span>"]])).includes("encerrado"))
})

test("Guariglia: despesas do lote entram na conta e o total bate com o do site", () => {
  const s = ler("guariglia")
  conferir(s, {
    modelo: "Fiat Strada Enduran CS13", ano: 2025, anoFabricacao: 2024, km: 59500, combustivel: "Flex", funcionamento: "Veículo Funcionando",
    lance: 50000, temLance: true, lanceMinimo: 48500, incremento: 500, local: "Caçapava - SP", ipva: "IPVA 2026 pago",
    complemento: "IPVA 2026 PAGO", defeitos: null, comissaoPage: 0.05, taxasLeilao: 2350, dataFim: Date.UTC(2026, 11, 29, 12, 0)
  })
  const { calc: c, params: p } = calc.analisar(s, {}, {})
  assert.strictEqual(c.custoArremate, 54850) // "Total a Pagar" da página
  assert.strictEqual(p.taxasOrigem, "auto")
})

test("Guariglia: sem lances, vale o lance inicial", () => {
  const s = ler("guariglia", [["MAIOR LANCE NO MOMENTO</h5><h3>R$ 50.000,00", "LANCE INICIAL</h5><h3>R$ 48.000,00"]])
  conferir(s, { lance: 48000, temLance: false })
})

test("Sodré Santoro: taxas saem da tabela de lances e o total bate", () => {
  const s = ler("sodre")
  conferir(s, {
    modelo: "Chevrolet Onix 10MT Joye", ano: 2018, anoFabricacao: 2017, km: 236099, combustivel: "Flex", possuiChave: true, monta: "Pequena Monta",
    lance: 12000, temLance: true, incremento: 500, local: "São José dos Pinhais - PR", ipva: "IPVA 2026 pago",
    taxasLeilao: 2527, defeitos: null, tipoLote: null, dataFim: Date.UTC(2026, 11, 28, 12, 30)
  })
  assert.strictEqual(calc.analisar(s, {}, {}).calc.custoArremate, 15127)
  assert.ok(ids(s).includes("monta-pequena"))
  assert.ok(calc.sinaisDeAtencao(ler("sodre", [["Categorias:</strong>Veículos", "Categorias:</strong>Imóveis"]])).some((x) => x.id === "nao-veiculo"))
})

test("Freitas: duas despesas, defeitos do texto e nada do texto padrão", () => {
  const s = ler("freitas")
  conferir(s, {
    modelo: "VW GOL 1.0", ano: 2013, anoFabricacao: 2012, km: null, combustivel: "Flex", possuiChave: false, monta: null,
    lance: 6000, temLance: true, lanceMinimo: 5000, incremento: 500, local: "SANTO ANDRE - SP", qtdFotos: 3,
    complemento: "SEM CHAVE / MOTOR QUEIMANDO OLEO / DANOS ESTRUTURAIS (LONGARINA DIA ESQ E DIR )",
    taxaOutros: 2350, taxaRemocao: 240, taxasLeilao: 2590, comissaoPage: 0.05, dataFim: Date.UTC(2027, 0, 5, 13, 0)
  })
  assert.ok(ids(s).includes("defeitos"))
  conferir(ler("freitas", [["<div>R$ 6.000,00</div>", "<div>ABERTO</div>"]]), { lance: 5000, temLance: false })
})

test("nenhum leiloeiro lê dados da conta no cabeçalho", () => {
  assert.doesNotMatch(JSON.stringify(Object.keys(leiloeiros).map((n) => ler(n))), /Fulano|:61000\b|61\.000/)
})

test("lote e endereço de cada site; listagens não abrem o painel", () => {
  const casos = {
    vip: ["https://www.vipleiloes.com.br/evento/anuncio/byd-dolphin-mini-gs-ev-62743", "62743", "https://www.vipleiloes.com.br/pesquisa"],
    guariglia: ["https://www.guariglialeiloes.com.br/item/107466/detalhes?page=1", "107466", "https://www.guariglialeiloes.com.br/lotes/search"],
    sodre: ["https://leilao.sodresantoro.com.br/leilao/29343/lote/2843028/", "2843028", "https://leilao.sodresantoro.com.br/leilao/26477/"],
    freitas: ["https://www.freitasleiloeiro.com.br/leiloes/lote?leilaoid=8252&lote=002", "8252-2", "https://www.freitasleiloeiro.com.br/Leiloes/Pesquisar?query="]
  }
  for (const [n, [lote, codigo, lista]] of Object.entries(casos)) {
    const l = leiloeiros[n]
    assert.strictEqual(l.codigoDaUrl(new URL(lote)), codigo, n)
    assert.strictEqual(l.codigoDaUrl(new URL(lista)), null, n)
    assert.strictEqual(l.codigoDaUrl(new URL(l.urlDoLote(new URL(lote)))), codigo, n)
    assert.strictEqual(sites.doLote(`${l.prefixo}-${codigo}`), n)
    assert.ok(sites.SITES[n].origens[0].includes(l.site), n)
  }
  assert.strictEqual(sites.doLote(`${copart.leitor.prefixo}-1083808`), "copart")
  assert.strictEqual(sites.doLote("5f0c1d2e-aaaa-bbbb"), null)
})

test("página irreconhecível: leitura insuficiente em todos", () => {
  for (const l of Object.values(leiloeiros)) {
    const s = l.snapshotDaPagina(lerHtml("<main><h1>Site novo</h1><p>Oferta 10</p></main>"))
    assert.strictEqual(l.leituraSuficiente(s), false, l.nome)
  }
})

test("o que está escondido na página não é lido", () => {
  const raiz = lerHtml("<div><p>KM</p><b>10</b></div>")
  raiz.children[0].checkVisibility = () => false
  assert.deepStrictEqual(require("../lib/leitura.js").lerPares(raiz, { km: ["km"] }, { soVisivel: true }), {})
})
