/**
 * Leilômetro — página de lote dos leiloeiros sem API (Copart, VIP, Guariglia, Sodré, Freitas)
 * Mesma interface de content/scrape.js (LM.scrape), lendo só a tela aberta.
 * Entra no lugar dele nos sites que o usuário liga (ver lib/sites.js).
 */
;(function () {
  "use strict"
  const LM = globalThis.LM

  const ESPERA_MAX_MS = 10000
  const INTERVALO_MS = 400

  const doSite = (l) => window.location.hostname === l.site || window.location.hostname.endsWith(`.${l.site}`)
  const leitor = [LM.copart.leitor, ...Object.values(LM.leiloeiros)].find(doSite)
  if (!leitor) return

  const url = () => new URL(window.location.href)
  const codigoDaUrl = () => leitor.codigoDaUrl(url())

  const isVehiclePage = () => !!codigoDaUrl()
  // O prefixo evita confusão entre leiloeiros no armazenamento
  const getLoteId = () => (codigoDaUrl() ? `${leitor.prefixo}-${codigoDaUrl()}` : null)
  const urlDoLote = () => leitor.urlDoLote(url())

  const lerTela = () => (leitor.confere(document.body, url()) ? leitor.snapshotDaPagina(document.body, { url: url() }) : null)

  async function coletarDados(loteId) {
    const limite = Date.now() + ESPERA_MAX_MS
    let s = lerTela()
    while (!(s && leitor.leituraSuficiente(s)) && Date.now() < limite) {
      await new Promise((r) => setTimeout(r, INTERVALO_MS))
      if (getLoteId() !== loteId) return {}
      s = lerTela()
    }
    if (s && leitor.leituraSuficiente(s)) return { ...s, leituraFraca: false }
    // Reserva: layout desconhecido. O painel abre assim mesmo, com campos para digitar.
    console.warn(`[Leilômetro] leitura incompleta (${leitor.nome}): o layout pode ter mudado`)
    const base = { tipoVenda: "leilao", fonte: "Página", lidoEm: Date.now(), ...(s || {}), leituraFraca: true }
    return { ...base, modelo: base.modelo || `Lote ${codigoDaUrl()}` }
  }

  const lerLanceDoDom = () => lerTela()?.lance || null

  // Modo Leilão: relê a tela, sem nenhuma chamada ao site
  async function consultar() {
    const lance = lerLanceDoDom()
    return lance ? { lance, lidoEm: Date.now() } : null
  }

  LM.scrape = {
    site: leitor.site,
    nome: leitor.nome,
    temApi: false,
    isVehiclePage,
    getLoteId,
    urlDoLote,
    coletarDados,
    consultar,
    lerLanceDoDom,
    camposLidos: leitor.camposLidos,
    // Sem classe fixa para observar: o Modo Leilão usa a releitura periódica
    elementoDoPainelDeLances: () => null
  }
})()
