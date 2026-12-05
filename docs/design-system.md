**English** | [Português](design-system.pt-BR.md)

# Design system

Leilômetro has two visual surfaces that share one language:

- **The injected panel** on `leilo.com.br` — `styles.css`, every rule scoped under `#leilometro-panel` and marked `!important`.
- **Extension pages** (options, comparator, welcome, report) — `ui/pages.css` with CSS custom properties. The popup (`popup/popup.html`) and the report (`report/report.html`) add a few inline styles with the same values.

The header comment of `styles.css` sums up the intent: a dark, premium financial dashboard with an industrial, analytical touch. Gold is the brand accent; green/amber/orange/red carry meaning (opportunity and risk) and are never decorative.

## Color tokens

### Base palette (`ui/pages.css` `:root`, hard-coded with the same values in `styles.css` and the popup)

| Token | Hex | Usage |
|---|---|---|
| `--bg` | `#0d1117` | Page and panel background; text on gold buttons |
| `--surface` | `#161b22` | Cards, popup header, panel header gradient start |
| `--surface-2` | `#1c2128` | Inputs, secondary buttons, info messages |
| `--border` | `#21262d` | Card and panel borders, tab underline |
| `--border-2` | `#30363d` | Input and button borders, empty score circle |
| `--text` | `#e6edf3` | Primary text |
| `--text-2` | `#c9d1d9` | Secondary text, body copy on welcome |
| `--muted` | `#8b949e` | Labels, section titles, "no data" state |
| `--faint` | `#6e7681` | Hints, inactive tabs, footer |
| `--gold` | `#f0ba32` | Brand: logo, primary button, active tab, focus ring, links, console logo |
| `--gold-2` | `#f5c842` | Primary button hover |
| `--green` | `#22c55e` | Success messages, "auto" tag, good opportunity |
| `--red` | `#ef4444` | Danger, "over the ceiling", tracking on (badge) |
| `--amber` | `#f59e0b` | Warnings, "attention" state |
| `--blue` | `#58a6ff` | "edited" tag (user-edited value) |

Extra text tints used on dark tinted backgrounds: `#f85149` (red text in panel alerts and the "stop tracking" button), `#f87171` / `#fca5a5` (error text on pages), `#f5c66b` (amber text for warnings and medium signals).

Tinted backgrounds follow one recipe: the semantic color at 6–15% alpha for the fill and 30–50% alpha for the border, e.g. `rgba(34, 197, 94, 0.15)` / `rgba(34, 197, 94, 0.3)` for the "auto" tag.

### Semantic scales (`lib/calc.js`)

The same colors drive the score ring, the popup score circle, the comparator and the toolbar badge.

| Opportunity score | Label | Hex |
|---|---|---|
| 80–100 | EXCELENTE | `#22c55e` |
| 60–79 | BOA | `#84cc16` |
| 40–59 | REGULAR | `#f59e0b` |
| 20–39 | ARRISCADA | `#f97316` |
| 0–19 | EVITAR | `#ef4444` |
| no FIPE | SEM DADOS | `#8b949e` |

| km/year (`classifyKmAno`) | Label | Hex |
|---|---|---|
| < 10,000 | Particular (private) | `#22c55e` |
| < 15,000 | Normal | `#86efac` |
| < 25,000 | Possível frota (possible fleet) | `#f59e0b` |
| < 35,000 | Intenso (heavy) | `#f97316` |
| ≥ 35,000 | Extremo/App (ride-hailing) | `#ef4444` |

| Compact bar state (`corSituacao`) | Left border | Meaning |
|---|---|---|
| `ok` | `#22c55e` | Bid comfortably below the ceiling |
| `atencao` | `#f59e0b` | N bids or fewer left (setting `alertaFaltamLances`) |
| `perigo` | `#ef4444` | Bid above the ceiling |

The AI verdict uses the same trio: `comprar` `#22c55e`, `cautela` `#f59e0b`, `evitar` `#ef4444`.

## Typography

| Role | Family | Weights | Where |
|---|---|---|---|
| UI text | **Space Grotesk**, then `system-ui, -apple-system, sans-serif` | 400, 500, 600, 700 | Panel body, pages (`--sans`), buttons, selects |
| Numbers and brand | **JetBrains Mono**, then `ui-monospace, monospace` | 400, 600, 700 | Money values, score number, inputs, brand name "LEILÔMETRO", `kbd` (`--mono`) |

Both are loaded with an `@import` from Google Fonts at the top of `styles.css` and `ui/pages.css`.

Scale in practice:

- **Panel** (dense, 320 px wide): base 13 px; most labels 10–12 px; tags and micro labels 8–9 px; key values 14–20 px.
- **Pages**: body 14 px / line-height 1.5; `h1` 22 px; `h2` 13 px uppercase with 1.2 px letter-spacing in `--muted`; field labels 12 px; hints 11 px; welcome hero `h1` 30 px.
- **Popup**: title 14 px mono gold; filters and meta 11 px.

## Spacing, radius, shadows, motion

- **Spacing:** no formal scale; values cluster on 4 / 6 / 8 / 10 / 12 / 14 / 16 / 20 px. Pages use a `.wrap` of max 980 px with 28 px top padding; cards use 16 × 18 px padding; grids use 14 px gaps.
- **Radius:** 3–5 px tags and small chips, 6–8 px inputs and buttons (pages `.btn` 8 px, inputs 7 px), 10 px cards, 12 px panel container, 50% for the score ring, popup score circle and AI button.
- **Shadows:**
  - Panel: `0 0 0 1px rgba(240,186,50,.08), 0 24px 48px rgba(0,0,0,.6), 0 0 60px rgba(240,186,50,.04)` (a faint gold glow, stronger on hover).
  - Tooltip: `0 10px 25px rgba(0,0,0,.6)`.
  - Focus ring: `0 0 0 2px rgba(240,186,50,.25)` in the panel, `.15` on pages.
  - AI floating button: `0 6px 18px rgba(0,0,0,.5)`.
- **Motion:** short transitions (0.15–0.2 s) on borders, backgrounds and shadows. Three keyframes in `styles.css`: `li-pisca` (blinking recording dot), `li-flash-amarelo` and `li-flash-vermelho` (panel flashes gold or red for 3 s when an Auction Mode alert fires).

## Layout and breakpoints

| Surface | Size | Responsive rules |
|---|---|---|
| Injected panel | fixed, 320 px wide, top 80 px / right 16 px by default, draggable (position saved in `lm_ui`), `z-index: 2147483647` | Clamped to the viewport when restoring position; compact and minimized modes |
| Popup | 360 px wide | none |
| Pages | `.wrap` max 980 px (welcome 860 px) | `@media (max-width: 600px)` reduces padding |
| Report | printable sheet | `@media print` and `@media (max-width: 640px)` |

## Dark mode

Dark only. There is no light theme and no `prefers-color-scheme` query; the palette is designed for dark backgrounds (similar to GitHub's dark palette). The report has a print stylesheet for paper output.

## Iconography

- **Emoji as icons**, no icon library: ⏰ reminder, ★/☆ marked, ⚖️ comparator, 🔔 tracking, 🤖 assistant, ⚠️ warnings, 🎥 no video, 🔑 no key, 📑 inspection report, ↻ refresh, ▭/▣ compact toggle, ×/− close/minimize.
- Extension icons: `icons/icon16.png`, `icon48.png`, `icon128.png`.
- The toolbar badge shows the score (up to 4 characters) in the score color, prefixed with ● in red while tracking.

## Core components

### Injected panel (`styles.css`, classes prefixed `li-`)

| Component | Classes | Variants / notes |
|---|---|---|
| Panel shell | `#leilometro-panel`, `.li-header`, `.li-brand`, `.li-controls`, `.li-body`, `.li-footer` | `.li-modo-compacto`, `.li-modo-minimizado`, `.li-arrastando`, `.li-flash`, `.li-flash-critico` |
| Collapsible section | `.li-section-header`, `.li-section-content`, `.li-collapse-icon` | `collapsed`; state saved in `lm_ui.secoesRecolhidas` |
| Value row | `.li-item`, `.li-item-label`, `.li-item-value` | `.li-item-full`, `.li-item-highlight`, `.li-warn`, `.li-not-found` |
| Score | `.li-score-ring` (conic-gradient by score), `.li-score-inner`, `.li-oport-badge` | badge tinted with the score color; `.li-badge-risco` when there are high signals |
| Origin tag | `.li-tag` | `.li-tag-auto` (green, from the site), `.li-tag-edit` (blue, edited by the user), `.li-tag-padrao` (grey, default setting) |
| Warning signs | `.li-sinais`, `.li-sinal` | `.li-sinal-alto` (red), `.li-sinal-medio` (amber) |
| Tooltip | `.li-tooltip-container`, `.li-tooltip-box` | opens on hover and on keyboard focus |
| Compact bar | `.li-cb` | `.li-cb-ok`, `.li-cb-atencao`, `.li-cb-perigo`; `.li-cb-live` toggle |
| Auction Mode | `.li-live-btn`, `.li-live-regras`, `.li-live-lista`, `.li-live-log`, `.li-spark` | `.li-live-on` turns the gold button into a red "stop" button |
| AI assistant | `.li-ai-fab`, `.li-ai-drawer`, `.li-ai-chips`, `.li-ai-msg`, `.li-ai-form` | messages `.li-ai-user`, `.li-ai-bot`, `.li-ai-erro`; `.li-ai-veredito`; `.li-ai-pensando` typing dots |
| Inputs | `.li-form-input`, `.li-fipe-input`, `.li-mini-input`, `.li-textarea` | gold border + ring on focus |

### Extension pages (`ui/pages.css`)

| Component | Classes | Variants |
|---|---|---|
| Button | `.btn` | `.btn-primary` (gold fill, dark text), `.btn-danger` (red tint), `.btn-sm`; `:disabled` at 45% opacity |
| Card | `.card` | — |
| Form field | `.field`, `label`, `.hint` | inputs use the mono font; checkboxes/radios/range use `accent-color: var(--gold)` |
| Tabs | `.tabs`, `.tab`, `.aba` | `.tab.ativa` gold text + gold underline |
| Message | `.msg` | `.msg.ok`, `.msg.erro`, `.msg.info` |
| Notice | `.aviso` | amber tinted box |
| Tag | `.tag` | — |
| Layout | `.wrap`, `.topo`, `.marca`, `.grid-2`, `.acoes`, `.rodape` | — |

### Popup (`popup/popup.html`)

Lot list item: a circular score chip in the score color, model + meta line (high-risk sign, bid, year, relative time) and icon buttons `.ibtn` for ★ marked, ⚖️ compare and × delete (`.on` when active). Filters "todos / favoritos".

## Accessibility notes

What the code does:

- `aria-label` on icon-only buttons (close, settings, AI, send, tracking) and `title` tooltips on most controls.
- The AI drawer is `role="dialog"`; warning signs use `role="note"`; the options page uses `role="tablist"` / `role="tab"`.
- Collapsible section headers respond to Enter and Space and update `aria-expanded`.
- Info tooltips are focusable (`tabindex="0"`) and open on focus, not just hover.
- Keyboard shortcut `Ctrl+Shift+L` toggles the panel; keystrokes inside the panel are stopped from reaching the site's own shortcuts.
- Visible focus style (gold border + ring) on inputs.
- Alerts are multi-channel: sound, color flash, tab title and system notification, so they do not rely on color or sound alone.

Gaps worth knowing:

- No `prefers-reduced-motion` handling for the flash animations.
- Emoji icons are read differently by screen readers; some buttons rely on `title` only.
- Small text sizes (8–10 px) in the panel and grey-on-dark hints (`#6e7681` on `#0d1117`) may fall below WCAG AA contrast.
- Score meaning is conveyed by color plus a text label (EXCELENTE, BOA…), which is good; the compact bar uses color plus numbers.

## Voice and tone

- **Language:** Brazilian Portuguese across the UI, prompts and store listing.
- **Direct and practical**, addressing the user as "você": "Decida o lance pelos números, não pela emoção." (welcome page).
- **Honest about uncertainty:** the AI system prompt forbids inventing FIPE or market data and asks to end decisions with a reminder to read the auction notice and inspect the vehicle; without FIPE the panel shows "SEM FIPE — INFORME A FIPE" instead of a fake score.
- **Explains the numbers:** tooltips spell out formulas ("Lance + comissão + taxas do leilão…"), and tags say where each value came from (auto, edited, default).
- **Short status messages** with a check mark: "✓ Salvo", "✓ Chave salva e acesso autorizado".
