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
  const CAMPO_DO_ROTULO = new Map(
    Object.entries(ROTULOS).flatMap(([campo, lista]) => lista.map((rotulo, ordem) => [rotulo, { campo, ordem }]))
  )
  const MAIOR_ROTULO = Math.max(...[...CAMPO_DO_ROTULO.keys()].map((r) => r.length)) + 4

  // Cabeçalho, rodapé, menu (onde ficam os dados da conta) e formulários ficam de fora
  const IGNORAR = new Set([
    "HEADER", "FOOTER", "NAV", "SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "IFRAME",
    "INPUT", "SELECT", "TEXTAREA", "BUTTON", "SVG"
  ])
  const ignorado = (el) => IGNORAR.has(String(el.tagName).toUpperCase()) || el.id === "leilometro-panel"

  // ─── TEXTO ─────────────────────────────────────────────────────────────────
  const limpar = (t) => String(t || "").replace(/\s+/g, " ").trim()

  const normalizar = (t) =>
    limpar(t)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s*:$/, "")

  // textContent com espaço entre elementos ("R$ 10" + "abaixo da FIPE" não se colam)
  function texto(no) {
    if (no.nodeType === 3) return no.nodeValue
    if (no.nodeType !== 1 || ignorado(no)) return ""
    return Array.from(no.childNodes, texto).join(" ")
  }

  function percorrer(el, visitar) {
    if (ignorado(el) || visitar(el) === false) return
    for (const filho of Array.from(el.children)) percorrer(filho, visitar)
  }

  // ─── RÓTULO → VALOR ────────────────────────────────────────────────────────
  function valorDoRotulo(el, rotulo) {
    let no = el
    for (let nivel = 0; nivel < 4 && no; nivel++) {
      // <b>Rótulo:</b> valor
      if (no.nextSibling?.nodeType === 3 && limpar(no.nextSibling.nodeValue)) return aceitar(no.nextSibling.nodeValue)
      // O irmão seguinte é o lugar do valor. Vazio significa "sem valor", não "procure adiante".
      const irmao = no.nextElementSibling
      // Já subiu e o pai tem muitos filhos? É uma lista de linhas: o irmão é outra linha, não o valor.
      if (irmao && nivel > 0 && no.parentElement.children.length > 3) return null
      if (irmao) return aceitar(texto(irmao))
      const pai = no.parentElement
      if (!pai) return null
      if (normalizar(texto(pai)) !== rotulo) return null
      no = pai
    }
    return null
  }

  function aceitar(t) {
    const v = limpar(t)
    if (!v || v === "-" || v.length > 600) return null
    // Caiu em outro rótulo: o valor deste estava vazio
    return CAMPO_DO_ROTULO.has(normalizar(v)) ? null : v
  }

  // → { campo: texto } com o primeiro valor de cada campo
  function lerPares(raiz) {
    const achados = {}
    percorrer(raiz, (el) => {
      if (/^H[1-6]$/i.test(el.tagName)) return false // títulos de seção repetem rótulos ("Condição")
      const bruto = el.textContent
      if (!bruto || bruto.trim().length > MAIOR_ROTULO) return
      const rotulo = normalizar(texto(el))
      const alvo = CAMPO_DO_ROTULO.get(rotulo)
      if (!alvo) return
      // Invólucro do rótulo: quem decide é o elemento de dentro
      if (Array.from(el.children).some((f) => normalizar(texto(f)) === rotulo)) return
      const atual = achados[alvo.campo]
      if (atual && atual.ordem <= alvo.ordem) return
      const valor = valorDoRotulo(el, rotulo)
      if (valor) achados[alvo.campo] = { valor, ordem: alvo.ordem }
    })
    return Object.fromEntries(Object.entries(achados).map(([c, a]) => [c, a.valor]))
  }

  // ─── CONVERSÕES ────────────────────────────────────────────────────────────
  function dinheiro(t) {
    const m = String(t || "").match(/R\$\s*(\d[\d.]*(?:,\d{1,2})?)/)
    return m ? parseFloat(m[1].replace(/\./g, "").replace(",", ".")) : null
  }

  const inteiro = (t) => {
    const n = parseInt(String(t || "").replace(/\D/g, ""), 10)
    return n > 0 ? n : null
  }

  const simNao = (t) => (/^sim\b/i.test(t || "") ? true : /^n[aã]o\b/i.test(t || "") ? false : null)

  // "Quarta | 30.12.2026 | 14:00 UTC". O site mostra no fuso do navegador; sem fuso, vale o local.
  function dataHora(t) {
    const m = String(t || "").match(
      /(\d{1,2})[./](\d{1,2})[./](\d{4})\D+(\d{1,2}):(\d{2})\s*(?:(UTC|GMT|BRT|AMT|ACT)(?![a-z]))?\s*([+-]\d{1,2})?/i
    )
    if (!m) return null
    const [d, mes, a, h, min] = m.slice(1, 6).map(Number)
    const base = { UTC: 0, GMT: 0, BRT: -3, AMT: -4, ACT: -5 }[String(m[6] || "").toUpperCase()]
    const fuso = m[7] != null ? Number(m[7]) : base
    if (fuso == null) return new Date(a, mes - 1, d, h, min).getTime()
    return Date.UTC(a, mes - 1, d, h - fuso, min)
  }

  // "RENAULT" → "Renault"; siglas curtas (BMW, KIA) ficam como estão
  const capitalizar = (t) =>
    limpar(t).replace(/\S+/g, (p) => (p.length > 3 ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p))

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
    let miniaturas = 0
    percorrer(raiz, (el) => {
      if (String(el.tagName).toUpperCase() === "IMG") {
        if (titulo && limpar(el.getAttribute("alt")) === titulo) miniaturas++
      } else if (total == null && el.textContent.trim().length < 12) {
        total = inteiro(limpar(texto(el)).match(/^1 ?\/ ?(\d{1,3})$/)?.[1])
      }
    })
    if (total) return { qtdFotos: total, fotosParcial: false }
    return miniaturas ? { qtdFotos: miniaturas, fotosParcial: true } : { qtdFotos: null, fotosParcial: null }
  }

  function primeiroTitulo(raiz) {
    let titulo = null
    percorrer(raiz, (el) => {
      if (!titulo && /^H1$/i.test(el.tagName)) titulo = limpar(texto(el)) || null
    })
    return titulo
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

  // valor null = "não encontrado"
  function camposLidos(s = {}) {
    return CAMPOS.filter(([, , , vendas]) => !vendas || vendas.includes(s.tipoVenda || "leilao")).map(
      ([rotulo, chave, formato]) => {
        const v = s[chave]
        return { rotulo, chave, formato: formato || "texto", valor: v == null || v === "" ? null : v }
      }
    )
  }

  // Menos de 6 campos: ou a página ainda carrega, ou a Copart mudou os rótulos
  const MINIMO_DE_CAMPOS = 6
  const leituraSuficiente = (s) => camposLidos(s).filter((c) => c.valor != null).length >= MINIMO_DE_CAMPOS

  const api = {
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
