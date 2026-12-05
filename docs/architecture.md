**English** | [Português](architecture.pt-BR.md)

# Architecture

Leilômetro is a Manifest V3 Chrome extension written in plain JavaScript with no build step. It has three kinds of runtime contexts:

- **Content scripts** injected into `leilo.com.br` (the panel, Auction Mode and the AI bubble).
- **A service worker** (`background.js`) for everything that needs extension privileges or must survive a closed tab: badge, notifications, alarms and AI HTTP calls.
- **Extension pages**: popup, options, comparator, report and welcome.

There is no backend of its own. `chrome.storage` is both the database and the event bus between contexts.

## 1. System context

```mermaid
flowchart TD
  User["User (auction buyer)"]

  subgraph Browser["Chrome"]
    subgraph Page["leilo.com.br lot page"]
      CS["Content scripts: main, scrape, panel, live, assistant"]
    end
    SW["Service worker (background.js)"]
    Pages["Extension pages: popup, options, compare, report, welcome"]
    Local[("chrome.storage.local: lot:id, lm_ui, lm_ai, instalacaoId")]
    Sync[("chrome.storage.sync: config")]
    ChromeAPIs["Chrome APIs: action badge, notifications, alarms, tabs, permissions"]
  end

  LeiloAPI["api.leilo.com.br /v1/lote/by-id/uuid"]
  OpenAI["OpenAI Chat Completions (optional)"]
  Gemini["Google Gemini generateContent (optional)"]
  LmApi["leilometro-api.onrender.com (optional, coming soon)"]
  Chats["chatgpt.com / gemini.google.com / claude.ai (no-key mode)"]
  Website["www.leilometro.com.br"]

  User --> CS
  User --> Pages
  CS -->|"fetch lot JSON"| LeiloAPI
  CS -->|"runtime.sendMessage"| SW
  Pages -->|"runtime.sendMessage (ai.status, ai.ask)"| SW
  CS <--> Local
  CS <--> Sync
  Pages <--> Local
  Pages <--> Sync
  Local -->|"storage.onChanged"| SW
  Sync -->|"storage.onChanged"| SW
  SW --> ChromeAPIs
  SW -->|"alarm: re-check end time"| LeiloAPI
  SW -->|"BYOK"| OpenAI
  SW -->|"BYOK"| Gemini
  SW -->|"managed quota"| LmApi
  SW -->|"tabs.create (allowlist)"| Chats
  Website -->|"onMessageExternal: leilometro_ping"| SW
```

### Module layering

Every file in `lib/` attaches itself to `globalThis.LM` and, when `module` exists, also exports through `module.exports`. The same file is therefore loaded by the content scripts (via `manifest.json`), by the service worker (via `importScripts`), by extension pages (via `<script>`) and by the Node tests (via `require`).

```mermaid
flowchart LR
  subgraph Lib["lib/ (shared, globalThis.LM)"]
    util["util.js"]
    calc["calc.js (pure, no DOM)"]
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

`lib/ai.js` is not in the content script list: provider calls only happen in the service worker (and in the options page for the "Test connection" button).

## 2. Message catalog

All messages go **to** the service worker. The service worker never sends messages to tabs; it reaches the UI only through `chrome.storage` changes, the badge and notifications.

| Message `type` | Sent by | Handler in `background.js` | Response |
|---|---|---|---|
| `badge` | `content/panel.js` (`enviarBadge`) | `action.setBadgeText` / `setBadgeBackgroundColor` for `sender.tab.id` | none |
| `notify` | `content/live.js` (`disparar`) | `notifications.create("lm|tabId|ts")` | none |
| `open` | panel, assistant | `tabs.create(runtime.getURL(path))` | none |
| `openOptions` | panel, assistant | `openOptionsPage()` or `options.html#hash` | none |
| `openUrl` | `content/assistant.js` (no-key mode) | `tabs.create` only if `LM.prompt.destinoPermitido(url)` | none |
| `ai.status` | assistant, compare, report | `LM.ai.status()` | `{ modo, configurado, externo, destino, provedorNome, modelo, ... }` |
| `ai.ask` | assistant, compare, report | `LM.ai.perguntar(msg)` | `{ ok, texto, json, modelo, em }` or `{ ok: false, erro, codigo }` |
| `"leilometro_ping"` (external) | `www.leilometro.com.br` | `onMessageExternal` | `{ installed: true, version }` |

Fire-and-forget messages go through `LM.util.enviar`, which swallows the "no receiver" error so the page console stays clean.

## 3. Content script / service worker / popup sequence

This is the core message flow: how the panel, the service worker and the popup cooperate without any of them calling each other directly, except for the content script's one-way messages.

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant CS as ContentScript
  participant API as LeiloAPI
  participant ST as ChromeStorage
  participant SW as ServiceWorker
  participant Popup

  Note over CS: main.js checks the route every 1s (SPA) and waits 1.2s for the page to render
  CS->>API: GET /v1/lote/by-id/uuid (30s in-memory cache)
  API-->>CS: lot JSON mapped to a snapshot by snapshotDaApi
  CS->>CS: merge with DOM bid if the page is ahead of the API
  CS->>ST: saveLot(id, snapshot, url) only if the lot was already saved
  CS->>CS: calc.analisar(snapshot, user, config) and render panel
  CS->>SW: sendMessage type badge with score and color
  SW->>SW: action.setBadgeText for sender tab

  User->>CS: clicks Lembrar on the panel
  CS->>ST: saveLot(id, favorito true) through the write queue
  ST-->>SW: storage.onChanged area local, key lot:id
  SW->>SW: debounce 1.5s then reagendarLembretes()
  SW->>SW: alarms.create(lembrete + id, when dataFim minus N minutes)

  User->>Popup: opens the toolbar popup
  Popup->>ST: listLots() and getConfig()
  ST-->>Popup: lots sorted by updatedAt
  User->>Popup: toggles star or compare on a lot
  Popup->>ST: saveLot(id, favorito or comparar)
  par storage fan-out
    ST-->>SW: storage.onChanged, alarms rescheduled
  and
    ST-->>CS: onLotsChanged(ids), panel re-renders if it shows that lot
  end

  Note over SW: later the alarm fires, even with the tab closed
  SW->>ST: getLot(id) and getConfig()
  SW->>API: buscarLote(id, forcar) to catch an extended end time
  SW->>ST: saveLot(id, fresh snapshot)
  SW->>User: notifications.create(lmlote + id) with bid and ceiling
  User->>SW: clicks the notification
  SW->>SW: focus the open lot tab or tabs.create(lot url)
```

Notes:

- The popup has no message channel to the service worker; writing to storage is enough. The service worker filters `storage.onChanged` to `lot:*` keys and the `lembreteMinutos` setting.
- The notification id carries its click target (`lm|tabId|ts` or `lmlote|lotId|ts`), so a click still works if the service worker was restarted in between.

## 4. AI assistant sequence

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant CS as ContentScript
  participant SW as ServiceWorker
  participant ST as ChromeStorage
  participant AI as AIProvider
  participant Chat as ExternalChat

  User->>CS: opens the robot bubble
  CS->>SW: sendMessage ai.status
  SW->>ST: getAi() mode, provider, key, model
  SW->>SW: permissions.contains(provider origin)
  SW-->>CS: status with configurado, externo, destino
  alt no-key mode (default)
    User->>CS: clicks a question chip
    CS->>CS: promptExterno(tarefa, contexto) and copy to clipboard
    CS->>SW: sendMessage openUrl with chat url
    SW->>SW: destinoPermitido(url) allowlist check
    SW->>Chat: tabs.create, user pastes with Ctrl+V
  else own key or Leilometro AI
    User->>CS: clicks a chip or types a question
    CS->>CS: hash(tarefa + contexto), look up lot.ai.cache
    alt same hash cached
      CS-->>User: show saved answer, no new charge
    else cache miss
      CS->>SW: sendMessage ai.ask with tarefa, contexto, historico
      SW->>AI: fetch, 90s timeout, keep-alive ping every 20s
      AI-->>SW: text or JSON
      SW-->>CS: sendResponse ok, texto, json, modelo
      CS->>ST: saveLot(id, ai.cache)
      CS-->>User: render with miniMarkdown (escaped first)
    end
  end
```

The API key is read only by `lib/ai.js` (service worker, and the options page when testing). The content script only receives the status and the answer.

## 5. Main user flows

### 5.1 Open a lot and analyze it

```mermaid
flowchart TD
  A["User opens leilo.com.br/lote/uuid"] --> B{"isVehiclePage()?"}
  B -->|"no"| Z["Nothing injected"]
  B -->|"yes"| C["Wait 1.2s for the SPA to render"]
  C --> D["coletarDados(loteId)"]
  D --> E{"API responded?"}
  E -->|"yes"| F["Snapshot from API"]
  F --> G{"DOM bid higher than API bid?"}
  G -->|"yes"| H["Use DOM bid, source API + page"]
  G -->|"no"| I["Keep API snapshot"]
  E -->|"no"| J["DOM selectors, then JSON-LD fallback"]
  H --> K["calc.analisar: cost, maximum bid, score, km/year, warning signs"]
  I --> K
  J --> K
  K --> L["Render panel and send badge"]
  L --> M{"User edits FIPE, margin, ceiling or costs?"}
  M -->|"yes"| N["saveLot(user edits), recalc fragments only"]
  N --> L
```

### 5.2 Auction Mode (live tracking)

```mermaid
flowchart TD
  A["User clicks Ativar rastreio"] --> B["sound.destravar() inside the click"]
  B --> C["Initial evaluation in silent mode"]
  C --> D["MutationObserver on the site's bid panel"]
  C --> E["Poll API every N seconds (2 to 30, default 3)"]
  D --> F["New bid value"]
  E --> F
  F --> G["aplicarSnapshot + save bid history"]
  G --> H{"Alert rule newly true?"}
  H -->|"bid above ceiling"| I["Critical sound + red flash"]
  H -->|"N bids or fewer left"| J["Beep + yellow flash"]
  H -->|"custom value reached"| J
  H -->|"less than 1 min to end"| J
  H -->|"no"| F
  I --> K["Tab title changes + notify message to service worker"]
  J --> K
  K --> F
```

### 5.3 Reminder for a marked lot

```mermaid
flowchart TD
  A["User marks lot (panel or popup)"] --> B["saveLot(favorito true)"]
  B --> C["storage.onChanged in service worker"]
  C --> D["reagendarLembretes: diff wanted vs existing alarms"]
  D --> E["alarm at dataFim minus lembreteMinutos"]
  E --> F["Alarm fires"]
  F --> G["Re-fetch lot from API"]
  G --> H{"End time pushed back?"}
  H -->|"yes"| I["Skip, the rescheduling handles it"]
  H -->|"no"| J["System notification with bid and ceiling"]
  J --> K["Click opens or focuses the lot tab"]
```

### 5.4 Compare and report

```mermaid
flowchart LR
  A["Panel or popup: add to comparator"] --> B["lot.comparar = true"]
  B --> C["compare.html: table with best/worst per row"]
  C --> D["Inline edits of FIPE, ceiling, repairs"]
  C --> E["Export CSV (UTF-8 BOM)"]
  C --> F["AI ranking (ai.ask tarefa ranking)"]
  G["Panel: Report button"] --> H["report.html?id=lotId"]
  H --> I["Print / save as PDF"]
  H --> J["Copy summary for WhatsApp"]
  H --> K["AI opinion (tarefa relatorio)"]
```

## 6. Data model

Everything lives in `chrome.storage`. One record per lot keeps writes small and lets listeners react per lot.

```mermaid
erDiagram
  LOT ||--|| SNAPSHOT : "snapshot"
  LOT ||--|| USER_EDITS : "user"
  LOT ||--o{ ALERT : "live.alertas"
  LOT ||--o{ BID_POINT : "live.historico (max 300)"
  LOT ||--o{ AI_CACHE_ENTRY : "ai.cache by tarefa"
  CONFIG ||--o{ LOT : "applied by calc.analisar"

  LOT {
    string id PK "uuid, stored under key lot:id"
    string url
    string site "leilo.com.br"
    number createdAt
    number updatedAt
    boolean favorito "drives reminders"
    boolean comparar "drives comparator"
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
    number intervaloPolling "seconds"
    number alertaFaltamLances
    number lembreteMinutos "0 disables"
  }
  UI_STATE {
    string posicao "key lm_ui"
    boolean minimizado
    boolean compacto
    string secoesRecolhidas
  }
  AI_SETTINGS {
    string modo "externo, leilometro, chave"
    string provedor "openai, gemini"
    string chave "key lm_ai, local only"
    string modelo
    boolean incluirNotas
    string destino "chatgpt, gemini, claude"
  }
```

`CONFIG` is in `chrome.storage.sync`; the rest is in `chrome.storage.local`. The lot store is capped at 300 lots; when exceeded, the oldest lots that are neither marked nor in the comparator are removed (`aplicarLimite`).

## 7. Panel and Auction Mode state machine

```mermaid
stateDiagram-v2
  state "No panel" as NoPanel
  state "Panel open" as PanelOpen
  state "Closed by user" as ClosedByUser

  [*] --> NoPanel
  NoPanel --> PanelOpen : lot route detected
  PanelOpen --> NoPanel : SPA route change
  PanelOpen --> ClosedByUser : close button or Ctrl+Shift+L
  ClosedByUser --> PanelOpen : Ctrl+Shift+L
  PanelOpen --> PanelOpen : site removed the node, garantir() remounts
  PanelOpen --> Tracking : Ativar rastreio
  Tracking --> PanelOpen : Parar rastreio
  Tracking --> NoPanel : SPA route change

  state Tracking {
    state "Rule armed" as Armed
    state "Rule fired" as Fired
    [*] --> Armed
    Armed --> Fired : condition becomes true, sound and notify
    Fired --> Armed : condition becomes false
  }
```

Each alert rule (`teto`, `faltam`, custom values, `fim`) fires once on the transition to true and is re-armed only when the condition turns false again (`live.disparados`). Conditions that are already true when tracking starts are registered silently, so turning tracking on does not beep.

## 8. Key technical decisions and trade-offs

- **No build, no framework.** Content scripts are listed in order in `manifest.json` and share `globalThis.LM`. Pros: zero tooling, the source is exactly what ships, easy Web Store review. Cons: no type checking or tree-shaking; load order matters and is maintained by hand.
- **One shared library for every context.** `lib/*.js` uses a UMD-like pattern (`module.exports` or `LM.*`), so `calc.js`, `api.js` and `prompt.js` run unchanged in the browser and in `node:test`. The service worker is a classic worker with `importScripts` instead of an ES module so it can load the same files.
- **API first, DOM as fallback.** `content/scrape.js` prefers `api.leilo.com.br` and only falls back to CSS selectors with a `-julho2026` suffix and JSON-LD. The selectors break on each site redesign; the API does not. During the live auction the DOM is updated before the API, so the higher of the two bids wins.
- **Two bid sources in Auction Mode.** A `MutationObserver` on the bid panel is fast and is not throttled in background tabs; API polling (2–30 s) is the safety net. Trade-off: more requests to the site while tracking.
- **Storage as the event bus.** Popup, options and comparator write to `chrome.storage`; the panel and the service worker subscribe to `storage.onChanged`. This avoids tab messaging and keeps an MV3 worker that may be asleep out of the critical path. Trade-off: last write wins across contexts; `storage.js` serializes writes only inside one context (`emFila`).
- **AI calls only in the service worker.** The content script runs next to a third-party page, so it never handles the key or calls providers. The worker adds a 90 s timeout (the free Render server can take about a minute to wake) and a keep-alive ping so MV3 does not kill it mid-request. Note: the key is stored unencrypted in `chrome.storage.local`, which content scripts can technically read; isolation is by convention in code, not enforced by the platform.
- **Optional host permissions.** OpenAI, Gemini and `leilometro-api` origins are requested at runtime, inside the click (`chrome.permissions.request` must be the first call in the user gesture). The default no-key mode needs no extra permission and opens only allowlisted chat URLs (`destinoPermitido`, covered by tests).
- **Answer caching by content hash.** AI answers are cached per lot and task with a hash of the context; same question with the same numbers does not call (or bill) the provider again.
- **Alarm-based reminders that re-check the source.** `chrome.alarms` survives a closed tab and a sleeping worker. When the alarm fires, the worker re-fetches the lot, because the auction end time is often extended; if so, it skips and lets the rescheduling handle it.
- **Escape-first rendering.** Every external value goes through `LM.util.esc` before `innerHTML`; AI output goes through `miniMarkdown`, which escapes first and then applies a small set of formatting.
- **Isolation from the host page.** The injected panel uses `all: initial`, `!important` on its rules and the max `z-index`, so the site's CSS cannot break it. Trade-off: a large, verbose stylesheet (`styles.css`).
