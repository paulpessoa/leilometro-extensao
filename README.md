**English** | [Português](README.pt-BR.md)

<img src="icons/icon128.png" alt="Leilômetro icon" width="64" align="right" />

# Leilômetro — Chrome Extension

> Real-time analysis for vehicle auctions: total cost, maximum bid and km/year, right on the lot page.

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-install-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/oifmcimfbbbjenddghinhddmmihfolpi/)
[![Site](https://img.shields.io/badge/site-leilometro.com.br-0a7?logo=googlechrome&logoColor=white)](https://leilometro.com.br)
[![Tests](https://github.com/paulpessoa/leilometro-extensao/actions/workflows/ci.yml/badge.svg)](https://github.com/paulpessoa/leilometro-extensao/actions/workflows/ci.yml)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla%2C%20no%20build-F7DF1E?logo=javascript&logoColor=black)
![Node test runner](https://img.shields.io/badge/tests-node%3Atest-339933?logo=nodedotjs&logoColor=white)

**Install:** [Chrome Web Store](https://chromewebstore.google.com/detail/oifmcimfbbbjenddghinhddmmihfolpi/) · **Website:** [leilometro.com.br](https://leilometro.com.br)

## About / Problem

Vehicle auctions move fast and the price on screen is not what you actually pay. On top of the bid there is the auctioneer's commission, yard/removal/inspection fees, and then repairs, paperwork and IPVA (vehicle tax). During a live auction it is easy to overshoot and buy a car that no longer leaves a profit.

**Leilômetro** opens a floating panel on the lot page at [leilo.com.br](https://leilo.com.br) and helps you decide the bid by the numbers, not by emotion. It reads the lot from the site's public API, computes the real cost and the highest bid that still yields your target margin, and, during the auction, tracks bids and beeps when you are getting close to your limit.

Plain JavaScript (no build step, no runtime dependencies). The pricing rules live in a DOM-free module (`lib/calc.js`) that is shared by every screen and covered by tests.

## Features

- **Cost at auction:** bid + commission + lot fees (read from the site's API; matches the site's "total to pay").
- **Maximum bid ("preço limite"):** the highest bid at which you still make your desired margin, after commission, fees and post-purchase costs (repairs, paperwork, IPVA).
- **My ceiling ("meu teto"):** an optional personal limit, used by the alerts.
- **Opportunity score (0–100)** and **km/year analysis** (private use, fleet, ride-hailing).
- **Warning signs:** lot **without video** (usually the car does not start or move), no key, no inspection report, failed report or report with notes. The score does not change, but the badge says "with risk signs".
- **Reminder:** mark a lot with ⏰/★ and get a system notification X minutes before the scheduled end, even with the tab closed (`chrome.alarms`).
- **Auction Mode:** "Ativar rastreio" (start tracking) during the auction. Beeps when you are N bids away from your ceiling, when the bid passes the ceiling (critical sound), when it reaches a value you chose, and 1 minute before the scheduled end. Also sends a system notification, changes the tab title and shows a bid chart and pace.
- **Compact mode:** a single bar with bid, ceiling, remaining bids and score, colored by status.
- **Comparator:** several vehicles side by side, best/worst per row highlighted, inline editing of FIPE/ceiling/repairs and CSV export.
- **Report:** printable page (print or save as PDF) or a summary copied for WhatsApp.
- **AI assistant in three modes** (Settings › IA): verdict, risks, suggested ceiling, inspection checklist, comparison with saved lots, ranking in the comparator and an opinion in the report.
  - **No key (default):** copies a ready-made question with the lot data and opens ChatGPT, Gemini or Claude. You just paste (Ctrl+V). Nothing is sent by the extension itself.
  - **Leilômetro AI (coming soon):** answer inside the panel, with a free daily quota, via `leilometro-api`. Optional permission.
  - **Own key (advanced):** OpenAI or Gemini, billed to your account.
- **Local data:** lots, notes and alerts stay in the browser (`chrome.storage.local`), with JSON backup/import.

Shortcut: `Ctrl+Shift+L` toggles the panel.

## Tech stack

| Layer | Tech | Why |
|---|---|---|
| Extension platform | Chrome Extension **Manifest V3** (`manifest.json`) | Required by the Chrome Web Store; service worker instead of a persistent background page |
| UI on the auction site | Content scripts in plain JS + injected CSS (`content/`, `styles.css`) | Runs inside `leilo.com.br`; no framework keeps the bundle small and the injection simple |
| Background | Classic service worker with `importScripts` (`background.js`) | Badge, notifications, alarms and AI calls; reuses the same `lib/` files as the content scripts |
| Shared modules | `globalThis.LM` namespace (`lib/*.js`) | Lets several scripts share code without a bundler; the same files also export via `module.exports` for Node tests |
| Extension pages | Static HTML + JS (`popup/`, `options/`, `compare/`, `report/`, `welcome/`) + `ui/pages.css` | Simple pages that read/write `chrome.storage` directly |
| Storage | `chrome.storage.local` (lots, UI state, AI settings) and `chrome.storage.sync` (config) | No own backend; `storage.onChanged` keeps every screen in sync |
| Data source | Public API `api.leilo.com.br/v1/lote/by-id/<uuid>`, with DOM and JSON-LD fallbacks (`lib/api.js`, `content/scrape.js`) | API is more stable than CSS classes that change on each site redesign |
| Sound | Web Audio API (`lib/sound.js`) | Alert tones generated in code, no audio files |
| AI (optional) | OpenAI Chat Completions, Google Gemini `generateContent`, or `leilometro-api` (`lib/ai.js`) | Bring-your-own-key or managed quota; all calls go through the service worker |
| Tests / CI | `node:test` + GitHub Actions on Node 22 (`tests/`, `.github/workflows/ci.yml`) | Zero dependencies; tests use a real API sample (`docs/amostra-api-lote.json`) |
| Packaging | `scripts/empacotar.mjs` (hand-written ZIP with zlib + CRC32) | Produces the Web Store zip with forward-slash paths, no dependencies |

## Architecture

```mermaid
flowchart LR
  Site["leilo.com.br (lot page)"] --> CS["Content scripts (panel, Auction Mode, assistant)"]
  CS -->|"fetch lot"| API["api.leilo.com.br"]
  CS -->|"runtime.sendMessage"| SW["Service worker (background.js)"]
  CS <-->|"read / write"| ST[("chrome.storage")]
  Pages["Popup, Options, Compare, Report"] <-->|"read / write"| ST
  ST -->|"storage.onChanged"| SW
  SW --> Chrome["Badge, notifications, alarms"]
  SW -->|"optional"| AI["OpenAI / Gemini / leilometro-api"]
```

The content script talks to the service worker through one-way messages; the popup and the other pages never message it, they write to `chrome.storage` and the service worker reacts to `storage.onChanged`. Full diagrams (components, user flows, message sequence, storage model, Auction Mode state machine): [docs/architecture.md](docs/architecture.md).

## Permissions and privacy

| Permission | Used for |
|---|---|
| `storage` | Store lots, notes and settings in the browser |
| `notifications` | Auction Mode alerts and closing reminders |
| `alarms` | Fire the reminder X minutes before the scheduled end, even with the tab closed |
| Host `*.leilo.com.br` | Read the open lot and query the site's API |
| Optional: `api.openai.com`, `generativelanguage.googleapis.com`, `leilometro-api.onrender.com` | Only requested if you enable AI with your own key or the Leilômetro AI. The no-key mode requests nothing |
| `externally_connectable` (`www.leilometro.com.br`) | Lets the website detect whether the extension is installed (`leilometro_ping` returns only the version) |

Lots and notes stay in the browser. No data is sent to Leilômetro servers; the only outbound traffic is to the AI provider you choose, and only when you use the assistant. Store listing texts and permission justifications: [docs/CHROME_WEB_STORE.md](docs/CHROME_WEB_STORE.md).

## Getting started

### Prerequisites

- Google Chrome (or another Chromium browser that loads MV3 extensions).
- Node.js 22 to run tests and build the store package (same version as CI). There is no `package.json` and nothing to `npm install`.

### Install in developer mode

1. Clone or download this repository.
2. Open `chrome://extensions/` and turn on **Developer mode**.
3. Click **Load unpacked** and select the repository folder.
4. If the Chrome Web Store version is installed, disable it so you do not get two panels.
5. Open a lot, for example `https://leilo.com.br/lote/<id>/`.

### Environment variables

None. The extension has no build step and reads no environment variables. AI keys (optional) are typed by the user in **Settings › IA** and stored in `chrome.storage.local` of that browser.

### Test

```bash
node --test "tests/*.test.js"
```

To simulate bids in Auction Mode without a real auction, run this in the console of a lot page with tracking on:

```js
localStorage.setItem("lm_debug", "1")
document.dispatchEvent(new CustomEvent("leilometro:simular", { detail: 40000 }))
```

### Build the Chrome Web Store package

```bash
node scripts/empacotar.mjs   # creates dist/leilometro-<version>.zip
```

## Project structure

```text
.
├── manifest.json          # Manifest V3: content scripts, service worker, permissions
├── background.js          # Service worker: message router, badge, notifications, alarms, AI calls
├── content/               # Runs on leilo.com.br
│   ├── scrape.js          #   route detection + data collection (API → DOM → JSON-LD)
│   ├── panel.js           #   floating panel (render, edits, persistence)
│   ├── live.js            #   Auction Mode (MutationObserver + polling, alerts)
│   ├── assistant.js       #   AI chat bubble
│   └── main.js            #   bootstrap, SPA route watcher, Ctrl+Shift+L
├── lib/                   # Shared modules on globalThis.LM (also loaded by Node tests)
│   ├── calc.js            #   pricing rules, score, km/year, warning signs (no DOM)
│   ├── api.js             #   leilo.com.br API client → snapshot
│   ├── storage.js         #   chrome.storage schema, write queue, migrations, backup
│   ├── ai.js              #   AI modes and OpenAI/Gemini/server adapters (service worker only)
│   ├── prompt.js          #   shared prompts + no-key mode
│   ├── sound.js           #   Web Audio alert tones
│   └── util.js            #   formatting, HTML escaping, mini-markdown
├── popup/                 # Saved lots list
├── options/               # Settings: pricing, alerts, AI, data/backup
├── compare/               # Comparator (table, CSV, AI ranking)
├── report/                # Printable report
├── welcome/               # Onboarding (opens on install)
├── ui/pages.css           # Shared style for extension pages
├── styles.css             # Style of the injected panel
├── tests/                 # node:test suites
├── scripts/empacotar.mjs  # Web Store zip builder
└── docs/                  # Store texts, API sample, architecture, design system
```

When the site changes its layout, start with `DIAGNOSTICO_LEILO.md` (selectors) and `content/scrape.js`.

## Documentation

- [Architecture](docs/architecture.md) — components, user flows, message sequence, storage model, trade-offs
- [Design system](docs/design-system.md) — colors, typography, components, accessibility
- [Chrome Web Store guide](docs/CHROME_WEB_STORE.md) — listing texts, permission justifications, privacy form (PT-BR)
- [Site diagnostics](DIAGNOSTICO_LEILO.md) — route, API and DOM selectors of leilo.com.br (PT-BR)
- [Improvement plan](PLANO_MELHORIAS.md) — phased plan and current status (PT-BR)
- [API sample](docs/amostra-api-lote.json) — real lot response used by the tests

## Roadmap

From the status section of [PLANO_MELHORIAS.md](PLANO_MELHORIAS.md), still pending:

- [ ] Submit v1.1.0 to the Chrome Web Store (manual step)
- [ ] Automatic FIPE lookup using `infocarFipeCodigo` (today the user may need to type it)
- [ ] Record final hammer prices when a lot closes (depends on the `situacao` values after closing)
- [ ] Score badges on the leilo.com.br listing page
- [ ] Other auction sites (each needs its own route/selector/API diagnosis)
- [ ] Leilômetro AI mode is marked as "coming soon" in the UI

## License

There is no `LICENSE` file in this repository. Original statement: this project is for personal and professional use by auction buyers; see the terms of use on the [landing page](https://leilometro.com.br).

## Author

**Paul Pessoa** — Frontend Engineer, Brazil
[GitHub](https://github.com/paulpessoa) · [LinkedIn](https://linkedin.com/in/paulmspessoa)
