/**
 * Leilômetro — página de lote da Copart Brasil
 * Mesma interface de content/scrape.js (LM.scrape), sem API: só a tela aberta.
 * Entra no lugar dele quando o usuário liga a Copart (ver lib/sites.js).
 */
;(function () {
  "use strict"
  const LM = globalThis.LM

  const ESPERA_MAX_MS = 10000
  const INTERVALO_MS = 400

  const codigoDaUrl = () => window.location.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?lot\/(\d{4,10})(?!\d)(?!\/photos)/i)?.[1] || null

  const isVehiclePage = () => /(^|\.)copart\.com\.br$/i.test(window.location.hostname) && !!codigoDaUrl()
  // O prefixo evita confusão com os ids do leilo.com.br no armazenamento
  const getLoteId = () => (codigoDaUrl() ? `copart-${codigoDaUrl()}` : null)
  const urlDoLote = () => `${window.location.origin}/lot/${codigoDaUrl()}`

  // A página troca de lote sem recarregar: só vale se o código na tela for o da URL
  const telaDoLote = () => LM.copart.codigoNaTela(document.body) === codigoDaUrl()

  const lerTela = () => (telaDoLote() ? LM.copart.snapshotDaPagina(document.body) : null)

  async function coletarDados(loteId) {
    const limite = Date.now() + ESPERA_MAX_MS
    let s = lerTela()
    while (!(s && LM.copart.leituraSuficiente(s)) && Date.now() < limite) {
      await new Promise((r) => setTimeout(r, INTERVALO_MS))
      if (getLoteId() !== loteId) return {}
      s = lerTela()
    }
    if (s && LM.copart.leituraSuficiente(s)) return { ...s, leituraFraca: false }
    // Reserva: layout desconhecido. O painel abre assim mesmo, com campos para digitar.
    console.warn("[Leilômetro] leitura incompleta da Copart: o layout pode ter mudado")
    return { modelo: `Lote ${codigoDaUrl()}`, tipoVenda: "leilao", fonte: "Página", lidoEm: Date.now(), ...(s || {}), leituraFraca: true }
  }

  const lerLanceDoDom = () => lerTela()?.lance || null

  // Modo Leilão: relê a tela, sem nenhuma chamada ao site
  async function consultar() {
    const lance = lerLanceDoDom()
    return lance ? { lance, lidoEm: Date.now() } : null
  }

  LM.scrape = {
    site: "copart.com.br",
    nome: "Copart",
    temApi: false,
    isVehiclePage,
    getLoteId,
    urlDoLote,
    coletarDados,
    consultar,
    lerLanceDoDom,
    camposLidos: LM.copart.camposLidos,
    // Sem classe fixa para observar: o Modo Leilão usa a releitura periódica
    elementoDoPainelDeLances: () => null
  }
})()
