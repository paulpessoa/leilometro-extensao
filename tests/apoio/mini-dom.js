/**
 * DOM mínimo para testar a leitura de páginas em Node, sem dependências.
 * Só o que lib/copart.js usa: árvore, textContent, irmãos, pai e atributos.
 */
"use strict"

const VAZIOS = new Set(["IMG", "INPUT", "BR", "HR", "META", "LINK"])
const ENTIDADES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&nbsp;": "\u00a0", "&quot;": '"' }
const decodificar = (t) => t.replace(/&(amp|lt|gt|nbsp|quot);/g, (e) => ENTIDADES[e])

class Texto {
  constructor(valor) {
    this.nodeType = 3
    this.nodeValue = valor
  }
  get textContent() {
    return this.nodeValue
  }
}

class Elemento {
  constructor(tag, atributos = {}) {
    this.nodeType = 1
    this.tagName = tag.toUpperCase()
    this.atributos = atributos
    this.childNodes = []
    this.parentElement = null
  }
  get id() {
    return this.atributos.id || ""
  }
  get children() {
    return this.childNodes.filter((n) => n.nodeType === 1)
  }
  get textContent() {
    return this.childNodes.map((n) => n.textContent).join("")
  }
  get nextSibling() {
    const irmaos = this.parentElement?.childNodes || []
    return irmaos[irmaos.indexOf(this) + 1] || null
  }
  get nextElementSibling() {
    const irmaos = this.parentElement?.children || []
    return irmaos[irmaos.indexOf(this) + 1] || null
  }
  getAttribute(nome) {
    return this.atributos[nome] ?? null
  }
}

function lerHtml(html) {
  const raiz = new Elemento("body")
  let atual = raiz
  for (const [, comentario, fecha, abre, attrs, texto] of html.matchAll(
    /(<!--[\s\S]*?-->)|<\/([a-z0-9]+)\s*>|<([a-z0-9]+)((?:\s+[a-z-]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/gi
  )) {
    if (comentario) continue
    if (texto) atual.childNodes.push(new Texto(decodificar(texto)))
    else if (abre) {
      const atributos = Object.fromEntries(
        [...attrs.matchAll(/([a-z-]+)(?:="([^"]*)")?/gi)].map(([, n, v]) => [n, decodificar(v || "")])
      )
      const el = new Elemento(abre, atributos)
      el.parentElement = atual
      atual.childNodes.push(el)
      if (!VAZIOS.has(el.tagName)) atual = el
    } else if (fecha) {
      if (atual.tagName !== fecha.toUpperCase()) throw new Error(`HTML da amostra: </${fecha}> dentro de <${atual.tagName}>`)
      atual = atual.parentElement
    }
  }
  if (atual !== raiz) throw new Error("HTML da amostra: tag sem fechar")
  return raiz
}

module.exports = { lerHtml }
