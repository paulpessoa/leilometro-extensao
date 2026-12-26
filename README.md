**English** | [Português](README.pt-BR.md)

# Leilômetro, Chrome extension

Chrome extension (Manifest V3) for people who bid on vehicle auctions in Brazil. On a lot page of [leilo.com.br](https://leilo.com.br) it shows the total cost of winning the lot, the highest bid that still keeps the margin you want, mileage per year and warning signs, and it can follow live bidding with sound and system notifications.

- Chrome Web Store: [install](https://chromewebstore.google.com/detail/oifmcimfbbbjenddghinhddmmihfolpi/)
- Website: [leilometro.com.br](https://leilometro.com.br)
- Documentation: [System design](docs/SYSTEM_DESIGN.md) · [Architecture](docs/architecture.md) · [Design system](docs/design-system.md) · [Changelog](CHANGELOG.md)

The interface is in Brazilian Portuguese.

## Screenshots

Extension pages, loaded unpacked from this repository and filled with the test fixture plus one made-up second vehicle:

![Comparison page](docs/screenshots/extension-compare.png)

| Report | Popup |
|---|---|
| ![Report page](docs/screenshots/extension-report.png) | ![Popup](docs/screenshots/extension-popup.png) |

Website:

| Desktop | Mobile |
|---|---|
| ![Website on desktop](docs/screenshots/site-desktop.png) | <img src="docs/screenshots/site-mobile.png" alt="Website on mobile" width="260"> |

## What it does

- Auction cost: bid, auctioneer commission and lot fees, read from the site's public API.
- Price limit: the highest bid that still leaves the target margin after commission, fees, repair, paperwork and vehicle tax.
- Optional personal ceiling, opportunity score (0 to 100) and mileage-per-year classification.
- Warning signs: lot without video, without key, without inspection report, failed report or report with remarks.
- Live auction mode: follows bids and alerts with sound, notification and tab title.
- Reminder before a saved lot closes, even with the tab closed.
- Comparison table with CSV export and a printable report.
- More auctioneers (beta, off by default): turn on Copart, VIP Leilões, Guariglia, Sodré Santoro or Freitas in the popup to get the panel on their lots, read from the open page only. See [docs/LEILOEIROS.md](docs/LEILOEIROS.md) (Portuguese), including the site terms.
- AI assistant: by default it copies a prompt with the lot data and opens ChatGPT, Gemini or Claude; optionally it calls OpenAI or Gemini with your own API key.

## Stack

Plain JavaScript without a build step or npm dependencies, Chrome Manifest V3, `chrome.storage`, `chrome.alarms`, Web Audio, tests with `node:test`, GitHub Actions.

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
  SW -->|"optional"| AI["OpenAI / Gemini"]
```

Full diagrams (components, user flows, message sequence, storage model, Auction Mode state machine) in [docs/architecture.md](docs/architecture.md) and design notes in [docs/SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md).

## Run it

1. Clone the repository.
2. Open `chrome://extensions/` and enable Developer mode.
3. Choose "Load unpacked" and select the repository folder.
4. Disable the store version if it is installed, to avoid two panels.
5. Open a lot page such as `https://leilo.com.br/lote/<id>/`. `Ctrl+Shift+L` toggles the panel.

Tests (Node 22, as in CI):

```bash
node --test "tests/*.test.js"
```

To simulate a bid in live mode without a real auction, with tracking on, run in the lot page console:

```js
localStorage.setItem("lm_debug", "1")
document.dispatchEvent(new CustomEvent("leilometro:simular", { detail: 40000 }))
```

Package for the Chrome Web Store (creates `dist/leilometro-<version>.zip`):

```bash
node scripts/empacotar.mjs
```

Store listing texts and permission justifications: [docs/CHROME_WEB_STORE.md](docs/CHROME_WEB_STORE.md).

## Permissions and privacy

| Permission | Purpose |
|---|---|
| `storage` | Saved lots, notes and settings, kept in the browser |
| `notifications` | Live auction alerts and reminders |
| `alarms` | Reminder before a saved lot closes |
| Host `*.leilo.com.br` | Read the open lot and query the site's API |
| `scripting` | Registers the panel on the auctioneers you turn on |
| Optional: the five auctioneer sites above | Requested one by one, only when you turn a site on in the popup |
| Optional: `api.openai.com`, `generativelanguage.googleapis.com` | Requested only when you save your own API key |
| `externally_connectable` (`www.leilometro.com.br`) | Lets the website check whether the extension is installed |

The extension sends nothing to a server run by the project. In the no-key AI mode the prompt goes to the chat site you pick: it is copied to the clipboard and, on ChatGPT and Claude, short prompts are also placed in the URL, so they reach that site when the tab opens. Prompts that include your notes are never placed in the URL.

## Layout

| Path | Content |
|---|---|
| `manifest.json`, `background.js` | Manifest and service worker |
| `lib/` | Calculation rules, site API reader, storage, prompts, AI adapters |
| `content/` | Panel injected into the lot page, live mode, assistant |
| `popup/`, `options/`, `compare/`, `report/`, `welcome/` | Extension pages |
| `tests/` | Unit tests |
| `docs/amostra-api-lote.json` | API response used as test fixture, with company and contact fields replaced |

## Status and next steps

Version 1.1.0 is published in the Chrome Web Store (store page updated on October 14, 2026). Versions 1.2.0 to 1.4.0 are in this repository and not yet submitted; see [CHANGELOG.md](CHANGELOG.md).

Next:

- Submit version 1.4.0 to the store.
- Ask Copart and Sodré Santoro for written permission before including them in the store package.
- Add tests for the leilo.com.br DOM fallback and live mode.
- Keep the AI key out of reach of content scripts.
- Support other auction sites.

The supported site is leilo.com.br; the other auctioneers are in beta. The DOM fallback in `content/scrape.js` depends on class names that change when the site is redesigned. The extension is a decision aid: read the auction notice and inspect the vehicle.

## License

No license file yet. The project is intended for personal and professional use by bidders.

Author: [Paul Pessoa](https://github.com/paulpessoa)
