/**
 * Leilômetro — leitura das páginas de lote de VIP, Guariglia, Sodré Santoro e Freitas
 *
 * Mesmas regras da Copart: só a página que o usuário abriu, só o texto visível, sem API,
 * sem cliques. Cada leiloeiro diz quais rótulos usa e como o lance aparece no site dele.
 * Layouts vistos em 25/12/2026, sem login. Para incluir outro, veja docs/LEILOEIROS.md.
 */
;(function (root) {
  "use strict"

  const { normalizarCombustivel } = root.LM?.api || require("./api.js")
  const L = root.LM?.leitura || require("./leitura.js")
  const { limpar, texto, lerPares, numeroBr, inteiro, simNao, dataHora, anos, capitalizar, primeiroTitulo } = L

  const VISIVEL = { soVisivel: true }
  const MINUTO = 60000

  // ─── PARTES COMUNS ─────────────────────────────────────────────────────────
  // "FIAT/STRADA", "PEUGEOT - PARTNER", "I/AUDI A5" (importado), "… 17/18" no fim
  const nome = (t) =>
    capitalizar(
      limpar(t)
        .replace(/^I\//i, "")
        .replace(/^([A-Z]{2,})\s*(?:\/|\s-\s)\s*/i, "$1 ")
        .replace(/\s*-?\s*\d{2,4}\/\d{2,4}$/, "")
    ).slice(0, 80) || null

  // Endereço → só a cidade: "…, CANOAS, RS - CEP: …", "… - SANTO ANDRE/SP"
  function cidade(t) {
    const comCep = String(t || "").match(/([^,]+),\s*([A-Z]{2})\s*-\s*CEP/)
    if (comCep) return `${limpar(comCep[1])} - ${comCep[2]}`
    const comBarra = String(t || "").match(/([^-,]+)\/([A-Z]{2})\s*$/)
    return comBarra ? `${limpar(comBarra[1])} - ${comBarra[2]}` : limpar(t) || null
  }

  function combustivel(t) {
    if (/gas\w*\s*\/\s*[aá]lc|[aá]lc\w*\s*\/\s*gas/i.test(t || "")) return "Flex"
    return normalizarCombustivel(t)
  }

  const ipvaPago = (t) => {
    const ano = t.match(/IPVA\s+(?:E LICENCIAMENTO\s+)?(20\d\d)\s+PAGO/i)?.[1]
    return ano ? `IPVA ${ano} pago` : null
  }

  const monta = (t) => limpar(t.match(/\b(pequena|m[eé]dia|grande)\s+monta\b/i)?.[0]) || null

  // O texto padrão do leiloeiro ("sem garantia de motor, câmbio…") vem depois e não descreve o lote
  const TEXTO_PADRAO =
    /\s*[/.-]*\s*(?:REGULARIZA[CÇ]|IPVA,? DPVAT|O? ?VE[IÍ]CULO (?:SER[AÁ] |[EÉ] )?VENDIDO|CASO HAJA NECESSIDADE|(?:DEMAIS )?CONDI[CÇ][OÕ]ES DE VENDA|QUALQUER D[EÉ]BITO|D[EÉ]BITOS)[\s\S]*$/i
  const observacao = (t) => limpar(String(t || "").replace(TEXTO_PADRAO, "")).slice(0, 300) || null

  const PROBLEMA =
    /sucata|sinistr|sem chave|motor (?:n[aã]o|batid|fundid|quei|trav|com|desmont)|n[aã]o (?:liga|funciona|engrena)|c[aâ]mbio (?:n[aã]o|com|quebr|trav)|danos? |longarina|estrutura(?:l|is)|enchente|alag|inc[eê]ndi|batendo|remarcad|falta(?:ndo)?\b/i
  const defeitos = (...partes) => partes.filter((t) => t && PROBLEMA.test(t)).join(" · ") || null

  // Vistos: "09:00", "09:30h". Leiloeiros mostram a hora de Brasília
  const pregao = (data, hora) => dataHora(`${data || ""} ${hora || ""} `.replace(/(\d{1,2}:\d{2})h?\s.*$/, "$1 BRT"))

  // Junta o que cada site leu com o que é igual em todos
  function montar(p) {
    return {
      modelo: null, versao: null, ano: null, anoFabricacao: null, km: null, combustivel: null, cambio: null,
      condicao: null, funcionamento: null, monta: null, possuiChave: null, comitente: null, complemento: null,
      defeitos: null, ipva: null, lance: null, temLance: null, qtdLances: null, lanceMinimo: null, incremento: null,
      local: null, dataFim: null, qtdFotos: null, comissaoPage: null, taxasLeilao: null, taxaOutros: null,
      dataTipo: "inicio",
      tipoVenda: "leilao",
      fotosParcial: false,
      fonte: "Página",
      ...p,
      taxasNaTela: p.taxasLeilao != null,
      possuiChave: p.possuiChave ?? (/sem chave/i.test(p.complemento || "") ? false : null)
    }
  }

  // Com lance, vale o maior; sem lance, o inicial (o painel mostra "sem lances")
  const lances = (atual, inicial) =>
    atual ? { lance: atual, temLance: true, lanceMinimo: inicial } : { lance: inicial, temLance: inicial ? false : null, lanceMinimo: inicial }

  const CAMPOS = {
    modelo: ["Veículo", "modelo"],
    ano: ["Ano modelo", "ano"],
    anoFabricacao: ["Ano de fabricação", "anoFabricacao"],
    km: ["Quilometragem", "km", "km"],
    combustivel: ["Combustível", "combustivel"],
    cambio: ["Câmbio", "cambio"],
    condicao: ["Procedência", "condicao"],
    funcionamento: ["Funcionamento", "funcionamento"],
    monta: ["Monta", "monta"],
    possuiChave: ["Chave", "possuiChave", "simnao"],
    comitente: ["Comitente", "comitente"],
    complemento: ["Observações", "complemento"],
    ipva: ["IPVA", "ipva"],
    lance: ["Lance atual ou inicial", "lance", "brl"],
    incremento: ["Incremento", "incremento", "brl"],
    taxasLeilao: ["Taxas do leilão", "taxasLeilao", "brl"],
    local: ["Local do veículo", "local"],
    dataFim: ["Data do pregão", "dataFim", "data"],
    qtdFotos: ["Fotos", "qtdFotos", "fotos"]
  }

  function criarLeitor({ campos, ler, ...def }) {
    const lista = campos.map((c) => CAMPOS[c])
    return {
      confere: () => true, // páginas recarregadas a cada lote
      ...def,
      snapshotDaPagina(raiz, { agora = Date.now(), url } = {}) {
        const t = limpar(texto(raiz, VISIVEL))
        return { ...montar(ler({ raiz, t, agora, titulo: primeiroTitulo(raiz) })), numeroLote: inteiro(url && def.codigoDaUrl(url)), lidoEm: agora }
      },
      camposLidos: (s) => L.camposLidos(lista, s),
      // Menos de 5 campos: a página ainda carrega, mudou, ou não é um veículo
      leituraSuficiente: (s) => L.quantosLidos(lista, s) >= 5
    }
  }

  // ─── VIP LEILÕES ───────────────────────────────────────────────────────────
  const vip = criarLeitor({
    prefixo: "vip",
    nome: "VIP Leilões",
    site: "vipleiloes.com.br",
    codigoDaUrl: (url) => url.pathname.match(/^\/evento\/anuncio\/[^/]*?(\d+)\/?$/i)?.[1] || null,
    urlDoLote: (url) => url.origin + url.pathname,
    campos: ["modelo", "ano", "anoFabricacao", "km", "combustivel", "cambio", "condicao", "funcionamento", "possuiChave", "comitente", "complemento", "lance", "incremento", "taxasLeilao", "local", "dataFim", "qtdFotos"],
    ler({ raiz, t, agora, titulo }) {
      const p = lerPares(
        raiz,
        {
          veiculo: ["veiculo"], ano: ["ano"], km: ["km"], combustivel: ["combustivel"], cambio: ["cambio"], chave: ["chave"],
          funcionando: ["funcionando na entrada"], procedencia: ["procedencia"], local: ["localizacao"], comitente: ["comitente"],
          inicial: ["oferta inicial"]
        },
        VISIVEL
      )
      const [, qtd, atual] = t.match(/(\d+)\s*lances?\s*-\s*valor atual\s*R\$\s*([\d.,]+)/i) || []
      const obs = observacao(t.match(/Observa[cç][oõ]es\s+(.{1,600}?)\s+Documentos\s+Todos os documentos/i)?.[1])
      // A página só mostra a contagem: "Início do leilão em 1 dia, 10 h, 17 min e 27 seg"
      const m = t.match(/In[ií]cio do leil[aã]o em\s+((?:\d+\s*(?:dias?|h|min|seg)\w*[\s,]*(?:e\s+)?)+)/i)?.[1]
      const parte = (re) => Number(m?.match(re)?.[1] || 0)
      const falta = ((parte(/(\d+)\s*dia/i) * 24 + parte(/(\d+)\s*h/i)) * 60 + parte(/(\d+)\s*min/i)) * MINUTO + parte(/(\d+)\s*seg/i) * 1000
      return {
        modelo: nome(p.veiculo || titulo),
        ...anos(p.ano),
        km: inteiro(p.km),
        combustivel: combustivel(p.combustivel && capitalizar(p.combustivel)),
        cambio: p.cambio || null,
        condicao: p.procedencia || null,
        funcionamento: p.funcionando ? (simNao(p.funcionando) ? "Funcionando na entrada" : "Não funcionava na entrada") : null,
        monta: monta(`${p.procedencia || ""} ${obs || ""}`),
        possuiChave: simNao(p.chave),
        comitente: p.comitente || null,
        complemento: obs,
        defeitos: defeitos(/sucata/i.test(obs || "") ? null : p.procedencia, obs),
        ...lances(Number(qtd) > 0 ? numeroBr(atual) : null, numeroBr(p.inicial) || numeroBr(atual)),
        qtdLances: qtd != null ? Number(qtd) : null,
        incremento: numeroBr(t.match(/\+ Incremento\s*(?:R\$)?\s*([\d.,]+)/i)?.[1]),
        local: cidade(p.local),
        dataFim: falta > 0 ? Math.round((agora + falta) / MINUTO) * MINUTO : null,
        encerrado: /leil[aã]o encerrado/i.test(t),
        qtdFotos: inteiro(t.match(/\b(\d{1,3}) Fotos\b/i)?.[1]),
        comissaoPage: 0.05, // Condições de venda da VIP, item 8 (lidas em 25/12/2026)
        taxasAusentes: "O valor muda conforme quem vende e está no edital (botão Condições, na página do lote)."
      }
    }
  })

  // ─── GUARIGLIA ─────────────────────────────────────────────────────────────
  const guariglia = criarLeitor({
    prefixo: "guariglia",
    nome: "Guariglia Leilões",
    site: "guariglialeiloes.com.br",
    codigoDaUrl: (url) => url.pathname.match(/^\/item\/(\d+)\/detalhes/i)?.[1] || null,
    urlDoLote: (url) => url.origin + url.pathname,
    campos: ["modelo", "ano", "anoFabricacao", "km", "combustivel", "funcionamento", "complemento", "ipva", "lance", "incremento", "taxasLeilao", "local", "dataFim"],
    ler({ raiz, t }) {
      const p = lerPares(
        raiz,
        {
          veiculo: ["marca/modelo"], ano: ["ano/modelo"], km: ["km"], combustivel: ["combustivel"], local: ["local de exposicao"],
          despesas: ["despesas"], data: ["data"], horario: ["horario"]
        },
        VISIVEL
      )
      // O aviso "O veículo será vendido…" vem logo depois da observação do lote
      const obs = observacao(t.match(/Observa[cç][oõ]es do Lote\s+(.{1,600}?)\s+O VE[IÍ]CULO SER[AÁ] VENDIDO/i)?.[1])
      const funciona = t.match(/Ve[ií]culo\s+(?:n[aã]o\s+)?funciona\w*/i)?.[0] || null
      const despesas = numeroBr(p.despesas)
      const comissao = numeroBr(t.match(/Comiss[aã]o\s*\((\d+(?:,\d+)?)\s*%\)/i)?.[1])
      return {
        modelo: nome(p.veiculo),
        ...anos(p.ano),
        km: inteiro(p.km),
        combustivel: combustivel(p.combustivel),
        funcionamento: funciona,
        monta: monta(obs || ""),
        complemento: obs,
        defeitos: defeitos(obs),
        ipva: ipvaPago(t),
        ...lances(
          numeroBr(t.match(/Maior lance(?: no momento)?\s*R\$\s*([\d.,]+)/i)?.[1]),
          numeroBr(t.match(/Lance inicial:?\s*R\$\s*([\d.,]+)/i)?.[1])
        ),
        incremento: numeroBr(t.match(/Incremento M[ií]nimo:?\s*R\$\s*([\d.,]+)/i)?.[1]),
        local: cidade(p.local),
        dataFim: pregao(p.data, p.horario),
        comissaoPage: comissao != null ? comissao / 100 : null,
        taxaOutros: despesas,
        taxasLeilao: despesas,
        taxasFonte: despesas != null ? "Despesas informadas no lote. Alguns vendedores cobram logística à parte (Condições de Venda, item 3.2)" : null
      }
    }
  })

  // ─── SODRÉ SANTORO ─────────────────────────────────────────────────────────
  const sodre = criarLeitor({
    prefixo: "sodre",
    nome: "Sodré Santoro",
    site: "sodresantoro.com.br",
    codigoDaUrl: (url) => url.pathname.match(/^\/leilao\/\d+\/lote\/(\d+)/i)?.[1] || null,
    urlDoLote: (url) => url.origin + url.pathname,
    campos: ["modelo", "ano", "anoFabricacao", "km", "combustivel", "monta", "possuiChave", "complemento", "ipva", "lance", "incremento", "taxasLeilao", "local", "dataFim"],
    ler({ raiz, t }) {
      const p = lerPares(
        raiz,
        {
          km: ["km"], combustivel: ["combustivel"], chave: ["chave de ignicao"], local: ["local do lote"], data: ["data"], categoria: ["categorias"]
        },
        VISIVEL
      )
      const descricao = t.match(/Descri[cç][aã]o Detalhada\s+(.{1,1500}?)\s+Dados sujeitos a altera/i)?.[1] || ""
      const veiculo = descricao.match(/^(.+?)\s+-\s+(\d{4}\/\d{4})\s+-/)
      // "13 - t*1 12.000,00 3.127,00 15.127,00": lance, comissão + outros pagamentos, total
      const linhas = [...t.matchAll(/\d+ - \S+ ([\d.]+,\d\d) ([\d.]+,\d\d) ([\d.]+,\d\d)/g)].map((m) => m.slice(1, 4).map(numeroBr))
      const [topo, anterior] = linhas
      const taxas = topo ? Math.max(0, Math.round((topo[1] - topo[0] * 0.05) * 100) / 100) : null
      const obs = observacao(descricao.replace(/^.*?Bem encontra-se:\s*[^-]*(?:-\s*[^-]*\/[A-Z]{2})?\s*-?/i, ""))
      return {
        modelo: nome(veiculo?.[1]),
        ...anos(veiculo?.[2]),
        km: inteiro(p.km),
        combustivel: combustivel(p.combustivel),
        monta: monta(descricao),
        possuiChave: simNao(p.chave),
        complemento: obs,
        defeitos: defeitos(obs),
        ipva: ipvaPago(descricao),
        ...lances(
          numeroBr(t.match(/Lance atual:?.{0,30}?R\$\s*([\d.,]+)/i)?.[1]) || topo?.[0] || null,
          numeroBr(t.match(/Lance (?:inicial|m[ií]nimo):?\s*R\$\s*([\d.,]+)/i)?.[1])
        ),
        incremento: topo && anterior && topo[0] > anterior[0] ? topo[0] - anterior[0] : null,
        local: cidade(p.local),
        dataFim: pregao(p.data, ""),
        tipoLote: p.categoria && !/ve[ií]culo/i.test(p.categoria) && /im[oó]ve/i.test(p.categoria) ? p.categoria : null,
        comissaoPage: topo ? 0.05 : null,
        taxaOutros: taxas,
        taxasLeilao: taxas,
        taxasFonte: taxas != null ? "“Comissão + Outros Pagtos” do último lance, menos 5% de comissão. Muda um pouco com o valor do lance" : null,
        taxasAusentes: "O site só mostra as taxas depois do primeiro lance."
      }
    }
  })

  // ─── FREITAS ───────────────────────────────────────────────────────────────
  const paramFreitas = (url) => {
    if (!/^\/leiloes\/lote(detalhes)?\/?$/i.test(url.pathname)) return null
    const q = Object.fromEntries([...url.searchParams].map(([k, v]) => [k.toLowerCase(), v]))
    const leilao = q.leilaoid, lote = q.lotenumero || q.lote
    return /^\d+$/.test(leilao || "") && /^\d+$/.test(lote || "") ? { leilao, lote: String(Number(lote)) } : null
  }
  const freitas = criarLeitor({
    prefixo: "freitas",
    nome: "Freitas Leiloeiro",
    site: "freitasleiloeiro.com.br",
    codigoDaUrl: (url) => {
      const q = paramFreitas(url)
      return q ? `${q.leilao}-${q.lote}` : null
    },
    urlDoLote: (url) => {
      const q = paramFreitas(url)
      return `${url.origin}/Leiloes/LoteDetalhes?leilaoId=${q.leilao}&loteNumero=${q.lote}`
    },
    campos: ["modelo", "ano", "anoFabricacao", "km", "combustivel", "monta", "possuiChave", "complemento", "lance", "incremento", "taxasLeilao", "local", "dataFim", "qtdFotos"],
    ler({ raiz, t }) {
      const p = lerPares(raiz, { data: ["data do leilao"], horario: ["horario"], local: ["visitacao/retirada"] }, VISIVEL)
      const descricao = t.match(/Descri[cç][aã]o completa:\s*(.{1,300}?)\s*Informa[cç][oõ]es importantes/i)?.[1] || ""
      const partes = descricao.split(/\s*,\s*/)
      const obs = observacao(t.match(/antes de participar do leil[aã]o:\s*(.{1,900})/i)?.[1])
      const valor = (re) => numeroBr(t.match(re)?.[1])
      const operacional = valor(/Despesas operacionais no valor de\s*R\$\s*([\d.,]+)/i)
      const logistica = valor(/Despesas de log[ií]stica no valor de\s*R\$\s*([\d.,]+)/i)
      const comissao = valor(/(\d+(?:,\d+)?)\s*%\s*referente [aà] comiss/i)
      const taxas = operacional != null || logistica != null ? (operacional || 0) + (logistica || 0) : null
      return {
        modelo: partes.length > 1 ? nome(partes[0]) : null,
        ...anos(partes[1]),
        km: inteiro(descricao.match(/\bKM:?\s*([\d.]+)/i)?.[1]),
        combustivel: combustivel(partes.find((x) => /gasol|[aá]lc|diesel|flex|el[eé]tr|h[ií]brid|gnv/i.test(x))),
        monta: monta(obs || ""),
        complemento: obs,
        defeitos: defeitos(obs),
        ...lances(valor(/Maior lance:?\s*R\$\s*([\d.,]+)/i), valor(/R\$\s*([\d.,]+)\s*Lance Inicial/i)),
        incremento: valor(/R\$\s*([\d.,]+)\s*Incremento M[ií]nimo/i),
        local: cidade(p.local),
        dataFim: pregao(p.data, p.horario),
        qtdFotos: L.contarImagens(raiz, (alt) => /^imagem lote$/i.test(alt)) || null,
        fotosParcial: false,
        comissaoPage: comissao != null ? comissao / 100 : null,
        taxaRemocao: logistica,
        taxaOutros: operacional,
        taxasLeilao: taxas,
        taxasFonte: taxas != null ? "Despesas operacionais e de logística informadas no lote" : null
      }
    }
  })

  const api = { vip, guariglia, sodre, freitas }

  if (typeof module !== "undefined" && module.exports) module.exports = api
  else (root.LM = root.LM || {}).leiloeiros = api
})(globalThis)
