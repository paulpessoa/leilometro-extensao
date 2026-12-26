/**
 * Leilômetro — leitura da página de lote da Copart Brasil
 *
 * Lê só o que já está na tela do lote que o usuário abriu. Não usa a API do site,
 * não segue links e não lê campos de formulário (como o "Lance Máximo" digitado).
 *
 * A leitura é por RÓTULO ("Lance Atual:" → valor ao lado), nunca por classe CSS:
 * o mesmo código serve para os dois layouts vistos em 25/12/2026 (leilão e Copart
 * Select) e aguenta mudanças de estilo. Rótulo novo? Acrescente em ROTULOS.
 */
;(function (root) {
  "use strict"

  const { extractYear } = root.LM?.util || require("./util.js")
  const { normalizarCombustivel } = root.LM?.api || require("./api.js")
  const L = root.LM?.leitura || require("./leitura.js")
  const { limpar, normalizar, texto, percorrer, dinheiro, inteiro, simNao, dataHora, capitalizar, primeiroTitulo } = L

  // ─── RÓTULOS CONHECIDOS (sem acento, minúsculos, sem ":") ──────────────────
  // Só o que está aqui é lido. Dados da conta do usuário não entram na lista.
  const ROTULOS = {
    marca: ["marca"],
    modeloBase: ["modelo"],
    versao: ["versao"],
    anoFabricacao: ["ano de fabricacao"],
    anoModelo: ["ano modelo", "ano"],
    km: ["km", "quilometragem"],
    combustivel: ["combustivel"],
    categoria: ["categoria"],
    condicao: ["condicao"],
    funcionamento: ["condicao de func.", "condicao de funcionamento", "funcionamento"],
    monta: ["tipo de monta"],
    documento: ["tipo de documento", "documento"],
    tipoChassi: ["tipo de chassi", "tipo do chassi"],
    chave: ["chave"],
    blindado: ["blindado"],
    comitente: ["comitente", "vendedor"],
    complemento: ["complemento"],
    notas: ["notas"],
    ipva: ["ipva"],
    laudo: ["laudo"],
    detalhes: ["detalhes"],
    fipe: ["valor fipe"],
    lance: ["lance atual"],
    precoVenda: ["valor de venda"],
    incremento: ["incremento"],
    patioVeiculo: ["patio veiculo", "localizacao"],
    patioLeilao: ["patio do leilao"],
    dataVenda: ["data da venda"]
  }
  const lerPares = (raiz) => L.lerPares(raiz, ROTULOS)

  function nomeDoVeiculo(p, titulo) {
    const nome = p.versao || capitalizar(p.modeloBase)
    if (!nome) return titulo || null
    const marca = capitalizar(p.marca)
    return limpar(marca && !normalizar(nome).startsWith(normalizar(marca)) ? `${marca} ${nome}` : nome).slice(0, 80)
  }

  // ─── TAXAS ─────────────────────────────────────────────────────────────────
  // Termos e Condições Gerais de Venda, rev. 60, de 20/08/2026, item 9.1.
  // São valores mínimos e mudam sem aviso: ao atualizar, mude também a VERSAO.
  const TAXAS = {
    versao: "Termos da Copart de 20/08/2026",
    comissao: 0.05,
    dsal: {
      moto: { G1: 300, G2: 350, G3: 400 },
      leve: { G1: 1100, G2: 1200, G3: 1200 },
      pesado: { G1: 2900, G2: 2900, G3: 3000 }
    },
    carregamento: { G1: 150, G2: 150, G3: 0 },
    // O grupo é o do pátio onde o veículo está, não o do pátio do leilão
    grupos: {
      G1: ["betim", "brasilia", "cacapava", "canoas", "curitiba", "embu", "eusebio", "goiania", "itaquaquecetuba", "osasco", "pirapora"],
      G2: ["recife", "jaboatao", "vitoria de santo antao"],
      G3: ["campo grande", "candeias", "cuiaba", "local do vendedor", "off site", "manaus", "porto seguro", "jaguara", "ribeirao preto"]
    },
    remocao: [
      [/tokio marine/, 250],
      [/banco honda/, 235]
    ]
  }

  function grupoDoPatio(patio) {
    const p = normalizar(patio)
    if (!p) return null
    return Object.keys(TAXAS.grupos).find((g) => TAXAS.grupos[g].some((nome) => p.includes(nome))) || null
  }

  function porteDaCategoria(categoria) {
    const c = normalizar(categoria)
    if (/^moto(s|c|n)/.test(c)) return "moto"
    if (/grande|caminh|onibus|\bvans?\b|reboque|carroceria|trator|maquina|trailer|treiler/.test(c)) return "pesado"
    if (/automove|pequen|medio/.test(c)) return "leve"
    return null
  }

  // null = não dá para afirmar; o painel usa a taxa padrão das configurações e avisa
  function estimarTaxas({ patio, categoria, comitente } = {}) {
    const vendedor = normalizar(comitente)
    if (/santander/.test(vendedor)) return null // tabela própria, nas Condições Específicas
    const grupo = grupoDoPatio(patio)
    const porte = porteDaCategoria(categoria)
    if (!grupo || !porte) return null
    const taxaDsal = TAXAS.dsal[porte][grupo]
    const taxaCarregamento = TAXAS.carregamento[grupo]
    const taxaRemocao = TAXAS.remocao.find(([re]) => re.test(vendedor))?.[1] || null
    return { taxaDsal, taxaCarregamento, taxaRemocao, taxasLeilao: taxaDsal + taxaCarregamento + (taxaRemocao || 0) }
  }

  // ─── SNAPSHOT ──────────────────────────────────────────────────────────────
  function codigoNaTela(raiz) {
    let codigo = null
    percorrer(raiz, (el) => {
      if (codigo || el.textContent.trim().length > 60) return
      codigo = limpar(texto(el)).match(/^c[oó]d(?:igo|\.)\s*(\d{4,10})\b/i)?.[1] || null
    })
    return codigo
  }

  // "1 / 11" (Select) ou as miniaturas do lote, que repetem o título no alt (leilão)
  function contarFotos(raiz, titulo) {
    let total = null
    percorrer(raiz, (el) => {
      if (total == null && el.textContent.trim().length < 12) {
        total = inteiro(limpar(texto(el)).match(/^1 ?\/ ?(\d{1,3})$/)?.[1])
      }
    })
    if (total) return { qtdFotos: total, fotosParcial: false }
    const miniaturas = titulo ? L.contarImagens(raiz, (alt) => alt === titulo) : 0
    return miniaturas ? { qtdFotos: miniaturas, fotosParcial: true } : { qtdFotos: null, fotosParcial: null }
  }

  function snapshotDaPagina(raiz, { agora = Date.now() } = {}) {
    const p = lerPares(raiz)
    const titulo = primeiroTitulo(raiz)
    const precoVenda = dinheiro(p.precoVenda)
    const lanceNaTela = dinheiro(p.lance)
    const tipoVenda =
      precoVenda && lanceNaTela == null ? "direta" : /venda futura/i.test(p.dataVenda || "") ? "futura" : "leilao"
    const direta = tipoVenda === "direta"

    const taxas = direta
      ? { taxasLeilao: 0, taxaDsal: null, taxaCarregamento: null, taxaRemocao: null }
      : estimarTaxas({ patio: p.patioVeiculo, categoria: p.categoria, comitente: p.comitente }) || {}
    const ipva = p.ipva ? `IPVA ${p.ipva}` : p.complemento?.match(/IPVA\s+\d{4}\s+[^\s,;-]+/i)?.[0] || null

    return {
      modelo: nomeDoVeiculo(p, titulo),
      versao: p.versao || null,
      ano: extractYear(p.anoModelo) || extractYear(titulo),
      anoFabricacao: extractYear(p.anoFabricacao),
      km: inteiro(p.km),
      combustivel: normalizarCombustivel(p.combustivel),
      categoria: p.categoria || null,
      condicao: p.condicao || null,
      funcionamento: p.funcionamento || null,
      monta: p.monta || null,
      documento: p.documento || null,
      tipoChassi: p.tipoChassi || null,
      possuiChave: simNao(p.chave),
      blindado: simNao(p.blindado),
      comitente: p.comitente || null,
      complemento: [p.complemento, p.notas].filter(Boolean).join(" · ") || null,
      ipva,
      laudo: p.laudo || null,
      laudoObs: p.detalhes || null,
      fipeScraped: dinheiro(p.fipe),
      lance: (direta ? precoVenda : lanceNaTela) || null,
      temLance: direta || lanceNaTela == null ? null : lanceNaTela > 0,
      incremento: dinheiro(p.incremento),
      local: p.patioVeiculo || null,
      patioLeilao: p.patioLeilao || null,
      dataFim: dataHora(p.dataVenda),
      dataTipo: "inicio", // é a hora em que o pregão começa, não a do encerramento do lote
      tipoVenda,
      ...contarFotos(raiz, titulo),
      comissaoPage: direta ? 0 : TAXAS.comissao,
      ...taxas,
      taxasFonte: direta ? "Copart Select: preço sem taxa extra, segundo a página" : taxas.taxasLeilao ? TAXAS.versao : null,
      numeroLote: inteiro(codigoNaTela(raiz)),
      fonte: "Página",
      lidoEm: agora
    }
  }

  // ─── LISTA "LIDO NA PÁGINA" ────────────────────────────────────────────────
  // [rótulo, chave no snapshot, formato, em que tipo de venda o campo existe]
  const CAMPOS = [
    ["Versão", "versao"],
    ["Ano modelo", "ano"],
    ["Ano de fabricação", "anoFabricacao"],
    ["Quilometragem", "km", "km"],
    ["Combustível", "combustivel"],
    ["Categoria", "categoria"],
    ["Condição (dano)", "condicao"],
    ["Funcionamento", "funcionamento"],
    ["Monta", "monta", null, ["leilao", "futura"]],
    ["Documento", "documento"],
    ["Chassi", "tipoChassi"],
    ["Chave", "possuiChave", "simnao"],
    ["Blindado", "blindado", "simnao"],
    ["Comitente", "comitente"],
    ["Complemento", "complemento", null, ["leilao", "futura"]],
    ["IPVA", "ipva"],
    ["Valor FIPE", "fipeScraped", "brl"],
    ["Lance atual", "lance", "brl", ["leilao", "futura"]],
    ["Preço de venda", "lance", "brl", ["direta"]],
    ["Incremento", "incremento", "brl", ["leilao"]],
    ["Pátio do veículo", "local"],
    ["Pátio do leilão", "patioLeilao", null, ["leilao"]],
    ["Data do pregão", "dataFim", "data", ["leilao", "futura"]],
    ["Fotos", "qtdFotos", "fotos"]
  ]

  const camposLidos = (s) => L.camposLidos(CAMPOS, s)

  // Menos de 6 campos: ou a página ainda carrega, ou a Copart mudou os rótulos
  const MINIMO_DE_CAMPOS = 6
  const leituraSuficiente = (s) => L.quantosLidos(CAMPOS, s) >= MINIMO_DE_CAMPOS

  // ─── LEITOR (interface comum com lib/leiloeiros.js) ─────────────────────────
  const codigoDaUrl = (url) =>
    url.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?lot\/(\d{4,10})(?!\d)(?!\/photos)/i)?.[1] || null

  const leitor = {
    prefixo: "copart",
    nome: "Copart",
    site: "copart.com.br",
    codigoDaUrl,
    urlDoLote: (url) => `${url.origin}/lot/${codigoDaUrl(url)}`,
    // A página troca de lote sem recarregar: só vale se o código na tela for o da URL
    confere: (raiz, url) => codigoNaTela(raiz) === codigoDaUrl(url),
    snapshotDaPagina,
    camposLidos,
    leituraSuficiente
  }

  const api = {
    leitor,
    ROTULOS,
    TAXAS,
    lerPares,
    dinheiro,
    dataHora,
    estimarTaxas,
    grupoDoPatio,
    porteDaCategoria,
    codigoNaTela,
    snapshotDaPagina,
    camposLidos,
    leituraSuficiente
  }

  if (typeof module !== "undefined" && module.exports) module.exports = api
  else (root.LM = root.LM || {}).copart = api
})(globalThis)
