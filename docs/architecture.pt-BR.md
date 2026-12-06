[English](architecture.md) | **Português**

# Arquitetura

O Leilômetro é uma extensão Chrome Manifest V3 em JavaScript puro, sem build. Ele tem três tipos de contexto de execução:

- **Content scripts** injetados no `leilo.com.br` (painel, Modo Leilão e balão de IA).
- **Um service worker** (`background.js`) para tudo que precisa de privilégio da extensão ou precisa sobreviver à aba fechada: badge, notificações, alarmes e chamadas HTTP de IA.
- **Páginas da extensão**: popup, opções, comparador, relatório e boas-vindas.

Não há backend próprio. O `chrome.storage` é ao mesmo tempo o banco de dados e o barramento de eventos entre os contextos.

## 1. Contexto do sistema

```mermaid
flowchart TD
  User["Usuário (arrematante)"]

  subgraph Browser["Chrome"]
    subgraph Page["Página do lote no leilo.com.br"]
      CS["Content scripts: main, scrape, panel, live, assistant"]
    end
    SW["Service worker (background.js)"]
    Pages["Páginas da extensão: popup, opções, comparador, relatório, boas-vindas"]
    Local[("chrome.storage.local: lot:id, lm_ui, lm_ai, instalacaoId")]
    Sync[("chrome.storage.sync: configuração")]
    ChromeAPIs["APIs do Chrome: badge, notificações, alarmes, abas, permissões"]
  end

  LeiloAPI["api.leilo.com.br /v1/lote/by-id/uuid"]
  OpenAI["OpenAI Chat Completions (opcional)"]
  Gemini["Google Gemini generateContent (opcional)"]
  LmApi["leilometro-api.onrender.com (opcional, em breve)"]
  Chats["chatgpt.com / gemini.google.com / claude.ai (modo sem chave)"]
  Website["www.leilometro.com.br"]

  User --> CS
  User --> Pages
  CS -->|"busca o JSON do lote"| LeiloAPI
  CS -->|"runtime.sendMessage"| SW
  Pages -->|"runtime.sendMessage (ai.status, ai.ask)"| SW
  CS <--> Local
  CS <--> Sync
  Pages <--> Local
  Pages <--> Sync
  Local -->|"storage.onChanged"| SW
  Sync -->|"storage.onChanged"| SW
  SW --> ChromeAPIs
  SW -->|"alarme: confere o horário de encerramento"| LeiloAPI
  SW -->|"chave própria"| OpenAI
  SW -->|"chave própria"| Gemini
  SW -->|"cota gerenciada"| LmApi
  SW -->|"tabs.create (lista permitida)"| Chats
  Website -->|"onMessageExternal: leilometro_ping"| SW
```

### Camadas de módulos

Cada arquivo de `lib/` se registra em `globalThis.LM` e, quando `module` existe, também exporta por `module.exports`. Assim o mesmo arquivo é carregado pelos content scripts (via `manifest.json`), pelo service worker (via `importScripts`), pelas páginas da extensão (via `<script>`) e pelos testes em Node (via `require`).

```mermaid
flowchart LR
  subgraph Lib["lib/ (compartilhado, globalThis.LM)"]
    util["util.js"]
    calc["calc.js (puro, sem DOM)"]
    api["api.js"]
    storage["storage.js"]
    prompt["prompt.js"]
    sound["sound.js"]
    ai["ai.js"]
  end

  Content["content/*.js"] --> util & calc & api & storage & sound & prompt
  Worker["background.js"] --> util & calc & api & storage & prompt & ai
  Options["options/"] --> util & calc & storage & sound & prompt & ai
  Compare["compare/"] --> util & calc & api & storage & prompt
  Report["report/"] --> util & calc & storage & prompt
  Popup["popup/"] --> util & calc & storage
  Tests["tests/ (node:test)"] --> calc & api & prompt
```

`lib/ai.js` não está na lista dos content scripts: as chamadas aos provedores só acontecem no service worker (e na página de opções, no botão "Testar conexão").

## 2. Catálogo de mensagens

Todas as mensagens vão **para** o service worker. O service worker nunca manda mensagem para as abas; ele só chega à interface por mudanças no `chrome.storage`, pelo badge e pelas notificações.

| `type` da mensagem | Enviada por | Tratamento no `background.js` | Resposta |
|---|---|---|---|
| `badge` | `content/panel.js` (`enviarBadge`) | `action.setBadgeText` / `setBadgeBackgroundColor` para `sender.tab.id` | nenhuma |
| `notify` | `content/live.js` (`disparar`) | `notifications.create("lm|tabId|ts")` | nenhuma |
| `open` | painel, assistente | `tabs.create(runtime.getURL(path))` | nenhuma |
| `openOptions` | painel, assistente | `openOptionsPage()` ou `options.html#hash` | nenhuma |
| `openUrl` | `content/assistant.js` (modo sem chave) | `tabs.create` só se `LM.prompt.destinoPermitido(url)` | nenhuma |
| `ai.status` | assistente, comparador, relatório | `LM.ai.status()` | `{ modo, configurado, externo, destino, provedorNome, modelo, ... }` |
| `ai.ask` | assistente, comparador, relatório | `LM.ai.perguntar(msg)` | `{ ok, texto, json, modelo, em }` ou `{ ok: false, erro, codigo }` |
| `"leilometro_ping"` (externa) | `www.leilometro.com.br` | `onMessageExternal` | `{ installed: true, version }` |

As mensagens "dispara e esquece" passam por `LM.util.enviar`, que engole o erro de "ninguém respondeu" para não sujar o console da página.

## 3. Sequência content script / service worker / popup

Este é o fluxo central de mensagens: como o painel, o service worker e o popup cooperam sem chamar um ao outro diretamente, exceto pelas mensagens de mão única do content script.

```mermaid
sequenceDiagram
  autonumber
  actor User as Usuario
  participant CS as ContentScript
  participant API as LeiloAPI
  participant ST as ChromeStorage
  participant SW as ServiceWorker
  participant Popup

  Note over CS: main.js confere a rota a cada 1s (SPA) e espera 1,2s a página renderizar
  CS->>API: GET /v1/lote/by-id/uuid (cache em memória de 30s)
  API-->>CS: JSON do lote convertido em snapshot por snapshotDaApi
  CS->>CS: usa o lance do DOM se a página estiver à frente da API
  CS->>ST: saveLot(id, snapshot, url) só se o lote já estava salvo
  CS->>CS: calc.analisar(snapshot, user, config) e desenha o painel
  CS->>SW: sendMessage type badge com score e cor
  SW->>SW: action.setBadgeText na aba de origem

  User->>CS: clica em Lembrar no painel
  CS->>ST: saveLot(id, favorito true) pela fila de gravação
  ST-->>SW: storage.onChanged área local, chave lot:id
  SW->>SW: espera 1,5s e chama reagendarLembretes()
  SW->>SW: alarms.create(lembrete + id, em dataFim menos N minutos)

  User->>Popup: abre o popup da barra
  Popup->>ST: listLots() e getConfig()
  ST-->>Popup: lotes ordenados por updatedAt
  User->>Popup: marca estrela ou comparar num lote
  Popup->>ST: saveLot(id, favorito ou comparar)
  par propagação pelo storage
    ST-->>SW: storage.onChanged, alarmes reagendados
  and
    ST-->>CS: onLotsChanged(ids), painel redesenha se mostra esse lote
  end

  Note over SW: depois o alarme dispara, mesmo com a aba fechada
  SW->>ST: getLot(id) e getConfig()
  SW->>API: buscarLote(id, forcar) para pegar prorrogação
  SW->>ST: saveLot(id, snapshot novo)
  SW->>User: notifications.create(lmlote + id) com lance e teto
  User->>SW: clica na notificação
  SW->>SW: foca a aba do lote ou tabs.create(url do lote)
```

Observações:

- O popup não tem canal de mensagem com o service worker; gravar no storage basta. O service worker filtra o `storage.onChanged` pelas chaves `lot:*` e pela configuração `lembreteMinutos`.
- O id da notificação carrega o destino do clique (`lm|tabId|ts` ou `lmlote|lotId|ts`), então o clique funciona mesmo se o service worker tiver sido reiniciado nesse meio-tempo.

## 4. Sequência do assistente de IA

```mermaid
sequenceDiagram
  autonumber
  actor User as Usuario
  participant CS as ContentScript
  participant SW as ServiceWorker
  participant ST as ChromeStorage
  participant AI as ProvedorIA
  participant Chat as ChatExterno

  User->>CS: abre o balão do robô
  CS->>SW: sendMessage ai.status
  SW->>ST: getAi() modo, provedor, chave, modelo
  SW->>SW: permissions.contains(origem do provedor)
  SW-->>CS: status com configurado, externo, destino
  alt modo sem chave (padrão)
    User->>CS: clica num chip de pergunta
    CS->>CS: promptExterno(tarefa, contexto) e copia para a área de transferência
    CS->>SW: sendMessage openUrl com a URL do chat
    SW->>SW: confere a lista permitida em destinoPermitido(url)
    SW->>Chat: tabs.create, usuário cola com Ctrl+V
  else chave própria ou IA do Leilômetro
    User->>CS: clica num chip ou digita uma pergunta
    CS->>CS: hash(tarefa + contexto), procura em lot.ai.cache
    alt mesmo hash em cache
      CS-->>User: mostra a resposta salva, sem cobrar de novo
    else sem cache
      CS->>SW: sendMessage ai.ask com tarefa, contexto, historico
      SW->>AI: fetch, timeout de 90s, ping de keep-alive a cada 20s
      AI-->>SW: texto ou JSON
      SW-->>CS: sendResponse ok, texto, json, modelo
      CS->>ST: saveLot(id, ai.cache)
      CS-->>User: renderiza com miniMarkdown (escapa antes)
    end
  end
```

A chave de API só é lida por `lib/ai.js` (no service worker e na página de opções, ao testar). O content script recebe apenas o status e a resposta.

## 5. Principais fluxos do usuário

### 5.1 Abrir um lote e analisar

```mermaid
flowchart TD
  A["Usuário abre leilo.com.br/lote/uuid"] --> B{"isVehiclePage()?"}
  B -->|"não"| Z["Nada é injetado"]
  B -->|"sim"| C["Espera 1,2s a SPA renderizar"]
  C --> D["coletarDados(loteId)"]
  D --> E{"API respondeu?"}
  E -->|"sim"| F["Snapshot da API"]
  F --> G{"Lance do DOM maior que o da API?"}
  G -->|"sim"| H["Usa o lance do DOM, fonte API + página"]
  G -->|"não"| I["Mantém o snapshot da API"]
  E -->|"não"| J["Seletores do DOM, depois JSON-LD"]
  H --> K["calc.analisar: custo, preço limite, score, KM/ano, sinais de atenção"]
  I --> K
  J --> K
  K --> L["Desenha o painel e envia o badge"]
  L --> M{"Usuário edita FIPE, margem, teto ou custos?"}
  M -->|"sim"| N["saveLot(edições), recalcula só os fragmentos"]
  N --> L
```

### 5.2 Modo Leilão (rastreio ao vivo)

```mermaid
flowchart TD
  A["Usuário clica em Ativar rastreio"] --> B["sound.destravar() dentro do clique"]
  B --> C["Avaliação inicial em modo silencioso"]
  C --> D["MutationObserver no painel de lances do site"]
  C --> E["Consulta a API a cada N segundos (2 a 30, padrão 3)"]
  D --> F["Novo valor de lance"]
  E --> F
  F --> G["aplicarSnapshot + salva histórico de lances"]
  G --> H{"Regra de alerta acabou de ficar verdadeira?"}
  H -->|"lance passou do teto"| I["Som crítico + flash vermelho"]
  H -->|"faltam N lances ou menos"| J["Apito + flash amarelo"]
  H -->|"valor escolhido atingido"| J
  H -->|"menos de 1 min para o fim"| J
  H -->|"não"| F
  I --> K["Título da aba muda + mensagem notify ao service worker"]
  J --> K
  K --> F
```

### 5.3 Lembrete de lote marcado

```mermaid
flowchart TD
  A["Usuário marca o lote (painel ou popup)"] --> B["saveLot(favorito true)"]
  B --> C["storage.onChanged no service worker"]
  C --> D["reagendarLembretes: compara alarmes desejados e existentes"]
  D --> E["Alarme em dataFim menos lembreteMinutos"]
  E --> F["Alarme dispara"]
  F --> G["Busca o lote de novo na API"]
  G --> H{"Encerramento foi prorrogado?"}
  H -->|"sim"| I["Ignora, o reagendamento cuida"]
  H -->|"não"| J["Notificação do sistema com lance e teto"]
  J --> K["Clique abre ou foca a aba do lote"]
```

### 5.4 Comparar e gerar relatório

```mermaid
flowchart LR
  A["Painel ou popup: adicionar ao comparador"] --> B["lot.comparar = true"]
  B --> C["compare.html: tabela com melhor/pior por linha"]
  C --> D["Edição de FIPE, teto e conserto na tabela"]
  C --> E["Exportar CSV (UTF-8 com BOM)"]
  C --> F["Ranking por IA (ai.ask tarefa ranking)"]
  G["Painel: botão Relatório"] --> H["report.html?id=lotId"]
  H --> I["Imprimir / salvar em PDF"]
  H --> J["Copiar resumo para o WhatsApp"]
  H --> K["Parecer da IA (tarefa relatorio)"]
```

## 6. Modelo de dados

Tudo fica no `chrome.storage`. Um registro por lote mantém as gravações pequenas e permite que os ouvintes reajam por lote.

```mermaid
erDiagram
  LOT ||--|| SNAPSHOT : "snapshot"
  LOT ||--|| USER_EDITS : "user"
  LOT ||--o{ ALERT : "live.alertas"
  LOT ||--o{ BID_POINT : "live.historico (max 300)"
  LOT ||--o{ AI_CACHE_ENTRY : "ai.cache por tarefa"
  CONFIG ||--o{ LOT : "aplicada por calc.analisar"

  LOT {
    string id PK "uuid, gravado na chave lot:id"
    string url
    string site "leilo.com.br"
    number createdAt
    number updatedAt
    boolean favorito "aciona lembretes"
    boolean comparar "aciona o comparador"
  }
  SNAPSHOT {
    string modelo
    number ano
    number km
    number lance
    number qtdLances
    number incremento
    number fipeScraped
    string fipeCodigo
    number comissaoPage
    number taxasLeilao
    number totalAPagar
    string laudo
    boolean possuiChave
    boolean temVideo
    number dataFim
    string fonte "API, Pagina, JSON-LD"
  }
  USER_EDITS {
    number fipe
    number marg
    number incremento
    number tetoLance
    number custoConserto
    number custoDocumentacao
    number custoIPVA
    string notas
  }
  ALERT {
    string id
    number valor
  }
  BID_POINT {
    number t
    number v
  }
  AI_CACHE_ENTRY {
    string tarefa
    string hash
    string texto
    string json
    number em
    string modelo
  }
  CONFIG {
    number margemRevenda "0.15"
    number comissaoLeiloeiro "0.05"
    number taxaPatio "350"
    number custoConserto "2500"
    number custoDocumentacao "800"
    number custoIPVA "1200"
    number incrementoLance "200"
    boolean somAtivo
    number volume
    boolean notificacoes
    number intervaloPolling "segundos"
    number alertaFaltamLances
    number lembreteMinutos "0 desliga"
  }
  UI_STATE {
    string posicao "chave lm_ui"
    boolean minimizado
    boolean compacto
    string secoesRecolhidas
  }
  AI_SETTINGS {
    string modo "externo, leilometro, chave"
    string provedor "openai, gemini"
    string chave "chave lm_ai, só local"
    string modelo
    boolean incluirNotas
    string destino "chatgpt, gemini, claude"
  }
```

`CONFIG` fica no `chrome.storage.sync`; o resto no `chrome.storage.local`. O armazenamento de lotes tem limite de 300; ao passar disso, os lotes mais antigos que não estão marcados nem no comparador são removidos (`aplicarLimite`).

## 7. Máquina de estados do painel e do Modo Leilão

```mermaid
stateDiagram-v2
  state "Sem painel" as NoPanel
  state "Painel aberto" as PanelOpen
  state "Fechado pelo usuário" as ClosedByUser

  [*] --> NoPanel
  NoPanel --> PanelOpen : rota de lote detectada
  PanelOpen --> NoPanel : mudança de rota na SPA
  PanelOpen --> ClosedByUser : botão fechar ou Ctrl+Shift+L
  ClosedByUser --> PanelOpen : Ctrl+Shift+L
  PanelOpen --> PanelOpen : site removeu o nó, garantir() remonta
  PanelOpen --> Rastreando : Ativar rastreio
  Rastreando --> PanelOpen : Parar rastreio
  Rastreando --> NoPanel : mudança de rota na SPA

  state Rastreando {
    state "Regra armada" as Armed
    state "Regra disparada" as Fired
    [*] --> Armed
    Armed --> Fired : condição fica verdadeira, som e notificação
    Fired --> Armed : condição volta a ser falsa
  }
```

Cada regra de alerta (`teto`, `faltam`, valores escolhidos, `fim`) dispara uma vez na transição para verdadeira e só é rearmada quando a condição volta a ser falsa (`live.disparados`). Condições que já são verdadeiras ao ligar o rastreio são registradas em silêncio, então ligar o rastreio não apita.

## 8. Principais decisões técnicas e trade-offs

- **Sem build e sem framework.** Os content scripts são listados em ordem no `manifest.json` e compartilham `globalThis.LM`. Prós: zero ferramental, o código-fonte é exatamente o que vai para a loja, revisão simples na Web Store. Contras: sem checagem de tipos nem tree-shaking; a ordem de carga importa e é mantida à mão.
- **Uma biblioteca para todos os contextos.** `lib/*.js` usa um padrão tipo UMD (`module.exports` ou `LM.*`), então `calc.js`, `api.js` e `prompt.js` rodam iguais no navegador e no `node:test`. O service worker é clássico, com `importScripts`, e não módulo ES, para carregar os mesmos arquivos.
- **API primeiro, DOM como reserva.** `content/scrape.js` prefere o `api.leilo.com.br` e só cai para seletores CSS com sufixo `-julho2026` e JSON-LD. Os seletores quebram a cada redesign do site; a API não. Durante o pregão o DOM atualiza antes da API, então vale o maior dos dois lances.
- **Duas fontes de lance no Modo Leilão.** Um `MutationObserver` no painel de lances é rápido e não sofre throttling em aba oculta; a consulta à API (2–30 s) é a rede de segurança. Trade-off: mais requisições ao site enquanto o rastreio está ligado.
- **Storage como barramento de eventos.** Popup, opções e comparador gravam no `chrome.storage`; o painel e o service worker escutam `storage.onChanged`. Isso evita mensagens para abas e tira do caminho crítico um worker MV3 que pode estar dormindo. Trade-off: entre contextos vale a última gravação; o `storage.js` serializa gravações só dentro de um mesmo contexto (`emFila`).
- **IA só no service worker.** O content script roda ao lado de uma página de terceiros, então nunca lida com a chave nem chama provedores. O worker usa timeout de 90 s (o servidor grátis no Render pode levar cerca de um minuto para acordar) e um ping de keep-alive para o MV3 não encerrá-lo no meio da chamada. Observação: a chave fica sem criptografia no `chrome.storage.local`, que content scripts conseguem ler tecnicamente; o isolamento é por convenção no código, não imposto pela plataforma.
- **Permissões de host opcionais.** As origens da OpenAI, do Gemini e da `leilometro-api` são pedidas em tempo de execução, dentro do clique (`chrome.permissions.request` precisa ser a primeira chamada do gesto do usuário). O modo padrão sem chave não pede permissão extra e só abre URLs de chat da lista permitida (`destinoPermitido`, coberto por testes).
- **Cache de respostas por hash do conteúdo.** As respostas da IA ficam em cache por lote e tarefa, com hash do contexto; a mesma pergunta com os mesmos números não chama (nem cobra) o provedor de novo.
- **Lembretes por alarme que reconferem a fonte.** O `chrome.alarms` sobrevive à aba fechada e ao worker dormindo. Quando o alarme dispara, o worker busca o lote de novo, porque o encerramento costuma ser prorrogado; se foi, ignora e deixa o reagendamento cuidar.
- **Renderização com escape primeiro.** Todo valor externo passa por `LM.util.esc` antes do `innerHTML`; a saída da IA passa pelo `miniMarkdown`, que escapa antes e depois aplica uma formatação mínima.
- **Isolamento da página hospedeira.** O painel injetado usa `all: initial`, `!important` nas regras e o `z-index` máximo, para o CSS do site não quebrá-lo. Trade-off: uma folha de estilo grande e verbosa (`styles.css`).
