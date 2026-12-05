# System design: Leilômetro Chrome extension

## Problem and user

The user bids on vehicle auctions on leilo.com.br. The lot page shows the current bid, but deciding how far to go means adding commission, lot fees and post-auction costs and comparing the result with the reference market value. The extension does this on the lot page and keeps watching during live bidding.

## End-to-end flow

```mermaid
flowchart LR
  U[User] --> P[Lot page on leilo.com.br]
  subgraph EXT[Chrome extension]
    CS[Content scripts<br/>panel, live mode, assistant]
    SW[Service worker<br/>alarms, notifications, AI]
    PG[Popup, options, compare, report]
    ST[(chrome.storage<br/>local and sync)]
  end
  P --> CS
  CS -->|fetch lot| API[api.leilo.com.br]
  CS <--> ST
  PG <--> ST
  SW <--> ST
  CS -->|runtime messages| SW
  SW -->|recheck closing time| API
  SW -->|own API key| LLM[OpenAI or Gemini]
  SW -.->|disabled in options| HOSTED[leilometro-api]
  CS -->|no-key mode: copy prompt, open tab| CHAT[ChatGPT, Gemini or Claude]
  WEB[leilometro.com.br] -->|installed check| SW
```

One action, opening a lot:

1. `content/main.js` checks the path every second, because the site is a single-page application.
2. `content/scrape.js` extracts the lot UUID and asks `lib/api.js` for `/v1/lote/by-id/<uuid>`.
3. If the page shows a higher bid than the API, the page value wins. If the API fails, data comes from the DOM and JSON-LD.
4. `lib/calc.js` merges site data, user edits and global settings, then computes cost, price limit and score.
5. `content/panel.js` renders the panel and `lib/storage.js` saves the lot.

## Data

There is no database. Everything is in `chrome.storage` (`lib/storage.js`).

| Key | Area | Content |
|---|---|---|
| settings keys | `sync` | Margin, default costs, alert preferences |
| `lot:<uuid>` | `local` | Site snapshot, user edits and notes, alerts, bid history (up to 300 points), AI cache |
| `lm_ui` | `local` | Panel position and collapsed sections |
| `lm_ai` | `local` | AI mode, provider, API key, model |
| `instalacaoId` | `local` | Random install identifier for the hosted AI quota |

The store keeps at most 300 lots and removes the oldest ones that are neither favorite nor in the comparison. Settings, UI state and lots can be exported and imported as JSON; the AI key is not exported.

## Decisions

| Decision | Alternative not taken | Why | Cost accepted |
|---|---|---|---|
| Plain JavaScript, no build | TypeScript with a bundler | The repository folder loads directly as an extension and has no dependencies | Script order in `manifest.json` is manual; modules share a global `LM` namespace; no static types |
| Calculation in pure functions | Compute inside UI code | Same rules for panel, popup, comparison, report and Node tests | Each file needs a small export shim for browser and Node |
| Site API first, DOM and JSON-LD as fallback | DOM scraping only | Structured fields for fees and closing time | The API is not under this project's control and has no published contract here |
| Live bids from `MutationObserver` plus polling | Polling only | The observer reacts as the page changes; polling covers gaps | Two sources to reconcile; the observer depends on site class names |
| Data only in the browser | Backend with accounts | Nothing to host, no user data to protect on a server | No sync of lots between devices, backup is manual |
| Lot questions to AI go through the service worker (the options page only tests the key) | Call from the content script | Requests to providers and key usage stay out of the page flow | Message passing and keep-alive handling for the worker |
| No-key AI mode as default | Require an API key | Usable without an account on a provider API | The user pastes the prompt by hand |
| Optional host permissions for AI | Declare them as required | The install prompt asks only for the auction site | Permission requests must happen inside a click handler |
| ZIP written by a local script | Archive tool of the operating system | Forward slashes and the same output path on any system, no dependency | ZIP format code to maintain (`scripts/empacotar.mjs`) |

## Paradigms and patterns

- Functional core: `lib/calc.js`, `lib/prompt.js` and the mapping in `lib/api.js` (`snapshotDaApi`) take data and return data.
- Event driven: `background.js` (runtime messages, alarms, storage changes, notification clicks), `content/live.js` (`MutationObserver`, timers).
- Declarative: permissions and script wiring in `manifest.json`.
- Module pattern with closures: every file under `lib/` and `content/`.
- Serialized writes with a promise queue: `emFila` in `lib/storage.js`.
- Adapters for AI providers: `chamarOpenAI`, `chamarGemini`, `chamarServidor` in `lib/ai.js`.
- Fallback chain: `coletarDados` in `content/scrape.js`.

## Security

- No user accounts in the extension.
- External and user text written into `innerHTML` is escaped with `esc` (`lib/util.js`); AI text goes through a small Markdown renderer that escapes first.
- The service worker opens external tabs for the no-key mode only for known chat addresses (`destinoPermitido` in `lib/prompt.js`).
- External messages are accepted only from `www.leilometro.com.br` and only answer a ping with the version.
- The user's API key is stored unencrypted in `chrome.storage.local`. The content scripts do not read it, but that storage area is accessible to them by default, so the separation is by convention.
- User notes are included in the AI context unless the user turns that off.
- In the no-key mode, short prompts are sent in the chat site's URL.
- Backup import checks only the application marker and that lots are a list; fields are not validated.
- "Delete all lots" keeps the AI settings and the install identifier.

## Operation and cost

The extension runs in the user's browser and is distributed through the Chrome Web Store. CI runs the unit tests on pushes to `main` and on pull requests (`.github/workflows/ci.yml`). There is no telemetry or error reporting in the extension, so breakage is noticed by use. The usual first symptom of a site redesign is the DOM selectors no longer matching.

## Limits and scale

- Load grows on the auction site: each open lot in live mode polls the API every 2 to 30 seconds (3 by default).
- A single supported site. Supporting another one means a new reader and mapping.
- A change in the API response shape or in class names breaks reading. The tests use a stored response and will not detect it.
- `chrome.storage.sync` and `local` quotas bound what can be saved.
- Tests cover calculation, API mapping and prompts. Storage, UI and live mode have no automated tests.

## Next milestones

| Milestone | Value to the user | Done when |
|---|---|---|
| New store release | No-key AI mode reaches installed users | Version bumped, package uploaded and approved |
| Contract check for the site API | Breakage found before users notice | A scheduled check compares a live response with the fields used |
| Isolate the AI key | Smaller exposure of the key | Content scripts cannot read it |
| Tests for storage and import | Backups do not corrupt data | Invalid files are rejected by tests |
| Second auction site | Works on more lots | Same panel on another site with its own fixture |
