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
    copart: {
      nome: "Copart",
      origens: ["https://*.copart.com.br/*"],
      // scripts que entram no lugar da leitura do leilo.com.br
      leitura: ["lib/copart.js", "content/scrape-copart.js"]
    }
  }
  const LEITURA_PADRAO = "content/scrape.js"

  // Mesma lista do manifest, trocando só a leitura da página
  function registro(id, manifest) {
    const base = manifest.content_scripts[0]
    return {
      id: `site-${id}`,
      matches: SITES[id].origens,
      js: base.js.flatMap((f) => (f === LEITURA_PADRAO ? SITES[id].leitura : [f])),
      css: base.css,
      runAt: base.run_at,
      persistAcrossSessions: true
    }
  }

  const ativo = (id) => chrome.permissions.contains({ origins: SITES[id].origens })

  // Deixa os scripts registrados iguais às permissões dadas (service worker)
  async function sincronizar() {
    for (const id of Object.keys(SITES)) {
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

  const api = { SITES, registro, ativo, sincronizar }

  if (typeof module !== "undefined" && module.exports) module.exports = api
  else (root.LM = root.LM || {}).sites = api
})(globalThis)
