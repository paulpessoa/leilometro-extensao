[English](design-system.md) | **Português**

# Design system

O Leilômetro tem duas superfícies visuais que falam a mesma língua:

- **O painel injetado** no `leilo.com.br` — `styles.css`, com todas as regras sob `#leilometro-panel` e marcadas com `!important`.
- **As páginas da extensão** (opções, comparador, boas-vindas, relatório) — `ui/pages.css`, com variáveis CSS. O popup (`popup/popup.html`) e o relatório (`report/report.html`) acrescentam alguns estilos inline com os mesmos valores.

O comentário de abertura do `styles.css` resume a intenção: um dashboard financeiro premium, tema escuro, com toque industrial-analítico. O dourado é o acento da marca; verde/âmbar/laranja/vermelho carregam significado (oportunidade e risco) e nunca são decorativos.

## Tokens de cor

### Paleta base (`:root` do `ui/pages.css`, repetida com os mesmos valores no `styles.css` e no popup)

| Token | Hex | Uso |
|---|---|---|
| `--bg` | `#0d1117` | Fundo das páginas e do painel; texto sobre botão dourado |
| `--surface` | `#161b22` | Cards, cabeçalho do popup, início do gradiente do cabeçalho do painel |
| `--surface-2` | `#1c2128` | Inputs, botões secundários, mensagens informativas |
| `--border` | `#21262d` | Bordas de card e do painel, linha das abas |
| `--border-2` | `#30363d` | Bordas de input e botão, círculo de score vazio |
| `--text` | `#e6edf3` | Texto principal |
| `--text-2` | `#c9d1d9` | Texto secundário, corpo da página de boas-vindas |
| `--muted` | `#8b949e` | Rótulos, títulos de seção, estado "sem dados" |
| `--faint` | `#6e7681` | Dicas, abas inativas, rodapé |
| `--gold` | `#f0ba32` | Marca: logo, botão primário, aba ativa, anel de foco, links, logo no console |
| `--gold-2` | `#f5c842` | Hover do botão primário |
| `--green` | `#22c55e` | Mensagens de sucesso, tag "auto", boa oportunidade |
| `--red` | `#ef4444` | Perigo, "passou do teto", rastreio ligado (badge) |
| `--amber` | `#f59e0b` | Avisos, estado de "atenção" |
| `--blue` | `#58a6ff` | Tag "editado" (valor editado pelo usuário) |

Tons de texto extras sobre fundos tingidos: `#f85149` (texto vermelho nos alertas do painel e no botão "parar rastreio"), `#f87171` / `#fca5a5` (texto de erro nas páginas), `#f5c66b` (texto âmbar de avisos e sinais médios).

Fundos tingidos seguem uma receita: a cor semântica com 6–15% de alfa no preenchimento e 30–50% na borda, por exemplo `rgba(34, 197, 94, 0.15)` / `rgba(34, 197, 94, 0.3)` na tag "auto".

### Escalas semânticas (`lib/calc.js`)

As mesmas cores pintam o anel de score, o círculo do popup, o comparador e o badge do ícone.

| Score de oportunidade | Rótulo | Hex |
|---|---|---|
| 80–100 | EXCELENTE | `#22c55e` |
| 60–79 | BOA | `#84cc16` |
| 40–59 | REGULAR | `#f59e0b` |
| 20–39 | ARRISCADA | `#f97316` |
| 0–19 | EVITAR | `#ef4444` |
| sem FIPE | SEM DADOS | `#8b949e` |

| KM/ano (`classifyKmAno`) | Rótulo | Hex |
|---|---|---|
| < 10.000 | Particular | `#22c55e` |
| < 15.000 | Normal | `#86efac` |
| < 25.000 | Possível frota | `#f59e0b` |
| < 35.000 | Intenso | `#f97316` |
| ≥ 35.000 | Extremo/App | `#ef4444` |

| Estado da barra compacta (`corSituacao`) | Borda esquerda | Significado |
|---|---|---|
| `ok` | `#22c55e` | Lance com folga abaixo do teto |
| `atencao` | `#f59e0b` | Faltam N lances ou menos (configuração `alertaFaltamLances`) |
| `perigo` | `#ef4444` | Lance acima do teto |

O veredito da IA usa o mesmo trio: `comprar` `#22c55e`, `cautela` `#f59e0b`, `evitar` `#ef4444`.

## Tipografia

| Papel | Família | Pesos | Onde |
|---|---|---|---|
| Texto de interface | **Space Grotesk**, depois `system-ui, -apple-system, sans-serif` | 400, 500, 600, 700 | Corpo do painel, páginas (`--sans`), botões, selects |
| Números e marca | **JetBrains Mono**, depois `ui-monospace, monospace` | 400, 600, 700 | Valores em reais, número do score, inputs, nome "LEILÔMETRO", `kbd` (`--mono`) |

As duas são carregadas com `@import` do Google Fonts no topo do `styles.css` e do `ui/pages.css`.

Escala na prática:

- **Painel** (denso, 320 px de largura): base 13 px; a maioria dos rótulos 10–12 px; tags e micro-rótulos 8–9 px; valores principais 14–20 px.
- **Páginas**: corpo 14 px / line-height 1.5; `h1` 22 px; `h2` 13 px em caixa alta com 1,2 px de espaçamento, em `--muted`; rótulos de campo 12 px; dicas 11 px; `h1` da boas-vindas 30 px.
- **Popup**: título 14 px mono dourado; filtros e metadados 11 px.

## Espaçamento, raios, sombras, movimento

- **Espaçamento:** não há escala formal; os valores se concentram em 4 / 6 / 8 / 10 / 12 / 14 / 16 / 20 px. As páginas usam `.wrap` de no máximo 980 px com 28 px de respiro no topo; cards com 16 × 18 px de padding; grids com 14 px de gap.
- **Raios:** 3–5 px em tags e chips pequenos, 6–8 px em inputs e botões (`.btn` das páginas 8 px, inputs 7 px), 10 px em cards, 12 px no contêiner do painel, 50% no anel de score, no círculo do popup e no botão da IA.
- **Sombras:**
  - Painel: `0 0 0 1px rgba(240,186,50,.08), 0 24px 48px rgba(0,0,0,.6), 0 0 60px rgba(240,186,50,.04)` (um brilho dourado discreto, mais forte no hover).
  - Tooltip: `0 10px 25px rgba(0,0,0,.6)`.
  - Anel de foco: `0 0 0 2px rgba(240,186,50,.25)` no painel, `.15` nas páginas.
  - Botão flutuante da IA: `0 6px 18px rgba(0,0,0,.5)`.
- **Movimento:** transições curtas (0,15–0,2 s) em bordas, fundos e sombras. Três keyframes no `styles.css`: `li-pisca` (ponto de gravação piscando), `li-flash-amarelo` e `li-flash-vermelho` (o painel pisca em dourado ou vermelho por 3 s quando um alerta do Modo Leilão dispara).

## Layout e breakpoints

| Superfície | Tamanho | Regras responsivas |
|---|---|---|
| Painel injetado | fixo, 320 px de largura, por padrão top 80 px / right 16 px, arrastável (posição salva em `lm_ui`), `z-index: 2147483647` | Posição limitada à viewport ao restaurar; modos compacto e minimizado |
| Popup | 360 px de largura | nenhuma |
| Páginas | `.wrap` com no máximo 980 px (boas-vindas 860 px) | `@media (max-width: 600px)` reduz o padding |
| Relatório | folha para impressão | `@media print` e `@media (max-width: 640px)` |

## Modo escuro

Só tema escuro. Não há tema claro nem `prefers-color-scheme`; a paleta foi pensada para fundo escuro (parecida com a paleta escura do GitHub). O relatório tem uma folha de estilo de impressão para papel.

## Iconografia

- **Emoji como ícone**, sem biblioteca de ícones: ⏰ lembrete, ★/☆ marcado, ⚖️ comparador, 🔔 rastreio, 🤖 assistente, ⚠️ avisos, 🎥 sem vídeo, 🔑 sem chave, 📑 laudo, ↻ atualizar, ▭/▣ modo compacto, ×/− fechar/minimizar.
- Ícones da extensão: `icons/icon16.png`, `icon48.png`, `icon128.png`.
- O badge da barra mostra o score (até 4 caracteres) na cor do score, com ● vermelho na frente durante o rastreio.

## Componentes principais

### Painel injetado (`styles.css`, classes com prefixo `li-`)

| Componente | Classes | Variantes / observações |
|---|---|---|
| Estrutura do painel | `#leilometro-panel`, `.li-header`, `.li-brand`, `.li-controls`, `.li-body`, `.li-footer` | `.li-modo-compacto`, `.li-modo-minimizado`, `.li-arrastando`, `.li-flash`, `.li-flash-critico` |
| Seção recolhível | `.li-section-header`, `.li-section-content`, `.li-collapse-icon` | `collapsed`; estado salvo em `lm_ui.secoesRecolhidas` |
| Linha de valor | `.li-item`, `.li-item-label`, `.li-item-value` | `.li-item-full`, `.li-item-highlight`, `.li-warn`, `.li-not-found` |
| Score | `.li-score-ring` (conic-gradient pelo score), `.li-score-inner`, `.li-oport-badge` | selo tingido com a cor do score; `.li-badge-risco` quando há sinais altos |
| Tag de origem | `.li-tag` | `.li-tag-auto` (verde, veio do site), `.li-tag-edit` (azul, editado pelo usuário), `.li-tag-padrao` (cinza, configuração padrão) |
| Sinais de atenção | `.li-sinais`, `.li-sinal` | `.li-sinal-alto` (vermelho), `.li-sinal-medio` (âmbar) |
| Tooltip | `.li-tooltip-container`, `.li-tooltip-box` | abre no hover e no foco pelo teclado |
| Barra compacta | `.li-cb` | `.li-cb-ok`, `.li-cb-atencao`, `.li-cb-perigo`; botão `.li-cb-live` |
| Modo Leilão | `.li-live-btn`, `.li-live-regras`, `.li-live-lista`, `.li-live-log`, `.li-spark` | `.li-live-on` troca o botão dourado por um botão vermelho de "parar" |
| Assistente de IA | `.li-ai-fab`, `.li-ai-drawer`, `.li-ai-chips`, `.li-ai-msg`, `.li-ai-form` | mensagens `.li-ai-user`, `.li-ai-bot`, `.li-ai-erro`; `.li-ai-veredito`; `.li-ai-pensando` (pontinhos de digitação) |
| Inputs | `.li-form-input`, `.li-fipe-input`, `.li-mini-input`, `.li-textarea` | borda dourada + anel no foco |

### Páginas da extensão (`ui/pages.css`)

| Componente | Classes | Variantes |
|---|---|---|
| Botão | `.btn` | `.btn-primary` (fundo dourado, texto escuro), `.btn-danger` (tom vermelho), `.btn-sm`; `:disabled` com 45% de opacidade |
| Card | `.card` | — |
| Campo de formulário | `.field`, `label`, `.hint` | inputs usam a fonte mono; checkbox/radio/range usam `accent-color: var(--gold)` |
| Abas | `.tabs`, `.tab`, `.aba` | `.tab.ativa` com texto e sublinhado dourados |
| Mensagem | `.msg` | `.msg.ok`, `.msg.erro`, `.msg.info` |
| Aviso | `.aviso` | caixa em tom âmbar |
| Tag | `.tag` | — |
| Layout | `.wrap`, `.topo`, `.marca`, `.grid-2`, `.acoes`, `.rodape` | — |

### Popup (`popup/popup.html`)

Item da lista de lotes: círculo com o score na cor do score, modelo + linha de metadados (sinal de risco alto, lance, ano, tempo relativo) e botões de ícone `.ibtn` para ★ marcar, ⚖️ comparar e × remover (`.on` quando ativo). Filtros "todos / favoritos".

## Acessibilidade

O que o código já faz:

- `aria-label` em botões só de ícone (fechar, configurações, IA, enviar, rastreio) e `title` na maioria dos controles.
- A gaveta da IA é `role="dialog"`; os sinais de atenção usam `role="note"`; a página de opções usa `role="tablist"` / `role="tab"`.
- Os cabeçalhos de seção recolhível respondem a Enter e Espaço e atualizam `aria-expanded`.
- Os tooltips de ajuda recebem foco (`tabindex="0"`) e abrem no foco, não só no hover.
- Atalho `Ctrl+Shift+L` abre/fecha o painel; teclas digitadas no painel não chegam aos atalhos do site.
- Estilo de foco visível (borda dourada + anel) nos inputs.
- Os alertas usam vários canais: som, flash de cor, título da aba e notificação do sistema, então não dependem só de cor ou só de som.

Lacunas conhecidas:

- Não há tratamento de `prefers-reduced-motion` para as animações de flash.
- Leitores de tela leem emojis de formas diferentes; alguns botões dependem só do `title`.
- Textos pequenos (8–10 px) no painel e dicas cinza sobre escuro (`#6e7681` em `#0d1117`) podem ficar abaixo do contraste WCAG AA.
- O significado do score é passado por cor e por rótulo em texto (EXCELENTE, BOA…), o que é bom; a barra compacta usa cor e números.

## Voz e tom

- **Idioma:** português do Brasil na interface, nos prompts e na ficha da loja.
- **Direto e prático**, falando com "você": "Decida o lance pelos números, não pela emoção." (página de boas-vindas).
- **Honesto sobre incerteza:** o prompt de sistema da IA proíbe inventar FIPE ou dados de mercado e pede que decisões terminem lembrando de ler o edital e vistoriar o veículo; sem FIPE, o painel mostra "SEM FIPE — INFORME A FIPE" em vez de um score inventado.
- **Explica os números:** tooltips mostram as fórmulas ("Lance + comissão + taxas do leilão…") e as tags dizem de onde veio cada valor (auto, editado, padrão).
- **Mensagens de status curtas** com check: "✓ Salvo", "✓ Chave salva e acesso autorizado".
