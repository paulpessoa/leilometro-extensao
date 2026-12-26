/**
 * Leilômetro — motor de leitura por rótulo
 *
 * Base comum dos leiloeiros sem API (lib/copart.js e lib/leiloeiros.js). Lê só o texto
 * que já está na tela: acha o rótulo ("Lance Atual:") e pega o valor ao lado, sem usar
 * classe CSS. Não segue links, não chama o site e não lê campos de formulário.
 */
;(function (root) {
  "use strict"

  // Cabeçalho, rodapé, menu (onde ficam os dados da conta) e formulários ficam de fora
  const IGNORAR = new Set([
    "HEADER", "FOOTER", "NAV", "SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "IFRAME",
    "INPUT", "SELECT", "TEXTAREA", "BUTTON", "SVG"
  ])
  const ignorado = (el) => IGNORAR.has(String(el.tagName).toUpperCase()) || /^(leilometro|lm-)/.test(el.id || "")
  // Alguns sites deixam avisos e valores zerados escondidos na página
  const escondido = (el) => typeof el.checkVisibility === "function" && !el.checkVisibility()

  // ─── TEXTO ─────────────────────────────────────────────────────────────────
  const limpar = (t) => String(t || "").replace(/\s+/g, " ").trim()

  const normalizar = (t) =>
    limpar(t)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s*:$/, "")

  // textContent com espaço entre elementos ("R$ 10" + "abaixo da FIPE" não se colam)
  function texto(no, { soVisivel = false } = {}) {
    if (no.nodeType === 3) return no.nodeValue
    if (no.nodeType !== 1 || ignorado(no) || (soVisivel && escondido(no))) return ""
    return Array.from(no.childNodes, (f) => texto(f, { soVisivel })).join(" ")
  }

  function percorrer(el, visitar, { soVisivel = false } = {}) {
    if (ignorado(el) || (soVisivel && escondido(el)) || visitar(el) === false) return
    for (const filho of Array.from(el.children)) percorrer(filho, visitar, { soVisivel })
  }

  // ─── RÓTULO → VALOR ────────────────────────────────────────────────────────
  // rotulos: { campo: ["rotulo sem acento e minusculo", ...] }, em ordem de preferência.
  // Devolve { campo: texto } com o primeiro valor de cada campo; o resto da página é ignorado.
  function lerPares(raiz, rotulos, { soVisivel = false } = {}) {
    const conhecidos = new Map(
      Object.entries(rotulos).flatMap(([campo, lista]) => lista.map((rotulo, ordem) => [rotulo, { campo, ordem }]))
    )
    const maior = Math.max(...[...conhecidos.keys()].map((r) => r.length)) + 4
    const achados = {}

    function aceitar(t) {
      const v = limpar(t)
      if (!v || v === "-" || v.length > 600) return null
      // Caiu em outro rótulo: o valor deste estava vazio
      return conhecidos.has(normalizar(v)) ? null : v
    }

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

    function guardar({ campo, ordem }, obterValor) {
      if (achados[campo] && achados[campo].ordem <= ordem) return
      const valor = obterValor()
      if (valor) achados[campo] = { valor, ordem }
    }

    percorrer(
      raiz,
      (el) => {
        if (/^H[1-6]$/i.test(el.tagName)) return false // títulos de seção repetem rótulos ("Condição")
        // Rótulo:<strong>valor</strong>
        const nos = Array.from(el.childNodes)
        nos.forEach((no, i) => {
          if (no.nodeType !== 3 || !/:\s*$/.test(no.nodeValue) || nos[i + 1]?.nodeType !== 1) return
          const alvo = conhecidos.get(normalizar(no.nodeValue))
          if (alvo) guardar(alvo, () => aceitar(texto(nos[i + 1])))
        })
        const bruto = el.textContent
        if (!bruto || bruto.trim().length > maior) return
        const rotulo = normalizar(texto(el))
        const alvo = conhecidos.get(rotulo)
        if (!alvo) return
        // Invólucro do rótulo: quem decide é o elemento de dentro
        if (Array.from(el.children).some((f) => normalizar(texto(f)) === rotulo)) return
        guardar(alvo, () => valorDoRotulo(el, rotulo))
      },
      { soVisivel }
    )
    return Object.fromEntries(Object.entries(achados).map(([c, a]) => [c, a.valor]))
  }

  // ─── CONVERSÕES ────────────────────────────────────────────────────────────
  // "1.234,56" → 1234.56
  const numeroBr = (t) => (/\d/.test(t || "") ? parseFloat(String(t).replace(/[^\d,]/g, "").replace(",", ".")) : null)

  function dinheiro(t) {
    const m = String(t || "").match(/R\$\s*(\d[\d.]*(?:,\d{1,2})?)/)
    return m ? numeroBr(m[1]) : null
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

  // "2024 / 2025" ou "17/18" → { anoFabricacao, ano }
  function anos(t) {
    const m = String(t || "").match(/(?<![\d/])(\d{4}|\d{2})\s*\/\s*(\d{4}|\d{2})(?![\d/])/)
    if (!m) return { anoFabricacao: null, ano: null }
    const completo = (a) => (a.length === 4 ? Number(a) : Number(a) > 50 ? 1900 + Number(a) : 2000 + Number(a))
    return { anoFabricacao: completo(m[1]), ano: completo(m[2]) }
  }

  // "RENAULT" → "Renault"; siglas curtas (BMW, KIA) e códigos (CS13) ficam como estão
  const capitalizar = (t) =>
    limpar(t).replace(/\S+/g, (p) => (p.length > 3 && !/\d/.test(p) ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p))

  // ─── FOTOS E TÍTULO ────────────────────────────────────────────────────────
  function contarImagens(raiz, serve) {
    let n = 0
    percorrer(raiz, (el) => {
      if (String(el.tagName).toUpperCase() === "IMG" && serve(limpar(el.getAttribute("alt")))) n++
    })
    return n
  }

  function primeiroTitulo(raiz) {
    let titulo = null
    percorrer(raiz, (el) => {
      if (!titulo && /^H1$/i.test(el.tagName)) titulo = limpar(texto(el)) || null
    })
    return titulo
  }

  // ─── LISTA "LIDO NA PÁGINA" ────────────────────────────────────────────────
  // campos: [rótulo, chave no snapshot, formato, em que tipo de venda o campo existe]
  // valor null = "não encontrado"
  const camposLidos = (campos, s = {}) =>
    campos
      .filter(([, , , vendas]) => !vendas || vendas.includes(s.tipoVenda || "leilao"))
      .map(([rotulo, chave, formato]) => {
        const v = s[chave]
        return { rotulo, chave, formato: formato || "texto", valor: v == null || v === "" ? null : v }
      })

  const quantosLidos = (campos, s) => camposLidos(campos, s).filter((c) => c.valor != null).length

  const api = {
    limpar,
    normalizar,
    texto,
    percorrer,
    lerPares,
    numeroBr,
    dinheiro,
    inteiro,
    simNao,
    dataHora,
    anos,
    capitalizar,
    contarImagens,
    primeiroTitulo,
    camposLidos,
    quantosLidos
  }

  if (typeof module !== "undefined" && module.exports) module.exports = api
  else (root.LM = root.LM || {}).leitura = api
})(globalThis)
