/**
 * Leilômetro — sites opcionais
 *
 * O leilo.com.br está no manifest. Os outros entram por permissão opcional, pedida
 * no clique do usuário: pôr um host novo em "host_permissions" desativaria a extensão
 * de quem já instalou até a pessoa aceitar de novo.
 */
;(function (root) {
  "use strict"

  const SITES = {
    copart: { nome: "Copart", origens: ["https://*.copart.com.br/*"] },
    vip: { nome: "VIP Leilões", origens: ["https://*.vipleiloes.com.br/*"] },
    guariglia: { nome: "Guariglia", origens: ["https://*.guariglialeiloes.com.br/*"] },
    sodre: { nome: "Sodré Santoro", origens: ["https://*.sodresantoro.com.br/*"] },
    freitas: { nome: "Freitas", origens: ["https://*.freitasleiloeiro.com.br/*"] }
  }
  // Scripts que entram no lugar da leitura do leilo.com.br
  const LEITURA = ["lib/leitura.js", "lib/copart.js", "lib/leiloeiros.js", "content/scrape-tela.js"]
  const LEITURA_PADRAO = "content/scrape.js"

  // Mesma lista do manifest, trocando só a leitura da página
  function registro(id, manifest) {
    const base = manifest.content_scripts[0]
    return {
      id: `site-${id}`,
      matches: SITES[id].origens,
      js: base.js.flatMap((f) => (f === LEITURA_PADRAO ? LEITURA : [f])),
      css: base.css,
      runAt: base.run_at,
      persistAcrossSessions: true
    }
  }

  // O pacote da loja pode sair sem alguns sites (scripts/empacotar.mjs --loja): vale o manifest
  const disponiveis = (manifest = chrome.runtime.getManifest()) =>
    Object.keys(SITES).filter((id) => SITES[id].origens.every((o) => (manifest.optional_host_permissions || []).includes(o)))

  const ativo = (id) => chrome.permissions.contains({ origins: SITES[id].origens })

  // Deixa os scripts registrados iguais às permissões dadas (service worker)
  async function sincronizar() {
    for (const id of disponiveis()) {
      const def = registro(id, chrome.runtime.getManifest())
      const [permitido, atuais] = await Promise.all([
        ativo(id),
        chrome.scripting.getRegisteredContentScripts({ ids: [def.id] })
      ])
      if (permitido && atuais.length) await chrome.scripting.updateContentScripts([def])
      else if (permitido) await chrome.scripting.registerContentScripts([def])
      else if (atuais.length) await chrome.scripting.unregisterContentScripts({ ids: [def.id] })
    }
  }

  // "copart-1083808" → "copart"; ids do leilo.com.br não têm prefixo conhecido
  const doLote = (loteId) => {
    const id = String(loteId || "").split("-")[0]
    return Object.hasOwn(SITES, id) ? id : null
  }

  const api = { SITES, disponiveis, doLote, registro, ativo, sincronizar }

  if (typeof module !== "undefined" && module.exports) module.exports = api
  else (root.LM = root.LM || {}).sites = api
})(globalThis)
