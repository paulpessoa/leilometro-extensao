[English](README.md) | **Português**

<img src="icons/icon128.png" alt="Ícone do Leilômetro" width="64" align="right" />

# Leilômetro — Extensão Chrome

> Análise de leilões de veículos em tempo real: custo total, preço limite de lance e KM/ano direto na página do lote.

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-instalar-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/oifmcimfbbbjenddghinhddmmihfolpi/)
[![Site](https://img.shields.io/badge/site-leilometro.com.br-0a7?logo=googlechrome&logoColor=white)](https://leilometro.com.br)
[![Tests](https://github.com/paulpessoa/leilometro-extensao/actions/workflows/ci.yml/badge.svg)](https://github.com/paulpessoa/leilometro-extensao/actions/workflows/ci.yml)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue)
![JavaScript](https://img.shields.io/badge/JavaScript-puro%2C%20sem%20build-F7DF1E?logo=javascript&logoColor=black)
![Node test runner](https://img.shields.io/badge/testes-node%3Atest-339933?logo=nodedotjs&logoColor=white)

**Instalar:** [Chrome Web Store](https://chromewebstore.google.com/detail/oifmcimfbbbjenddghinhddmmihfolpi/) · **Site:** [leilometro.com.br](https://leilometro.com.br)

## Sobre / Problema

Leilão de veículo é rápido e o valor na tela não é o que você paga. Em cima do lance entram a comissão do leiloeiro, taxas de pátio/remoção/vistoria e, depois, conserto, documentação e IPVA. No calor do pregão é fácil passar do ponto e arrematar um carro que já não dá lucro.

O **Leilômetro** abre um painel flutuante na página do lote no [leilo.com.br](https://leilo.com.br) e ajuda a decidir o lance pelos números, não pela emoção. Ele lê o lote na API pública do site, calcula o custo real e o maior lance que ainda garante a sua margem e, durante o pregão, acompanha os lances e apita quando você está chegando no limite.

JavaScript puro (sem build e sem dependências de runtime). As regras de cálculo ficam num módulo sem DOM (`lib/calc.js`), compartilhado por todas as telas e coberto por testes.

## Funcionalidades

- **Custo no leilão:** lance + comissão + taxas do lote (lidas da API do site; bate com o "total a pagar").
- **Preço limite:** o maior lance em que você ainda lucra a margem desejada, já descontando comissão, taxas e custos pós-arremate (conserto, documentação, IPVA).
- **Meu teto:** um limite pessoal opcional, usado pelos alertas.
- **Score de oportunidade (0–100)** e **análise de KM/ano** (particular, frota, aplicativo).
- **Sinais de atenção:** lote **sem vídeo** (normalmente o carro não liga ou não anda), sem chave, sem laudo cautelar, laudo reprovado ou com observações. O score não muda, mas o selo de oportunidade avisa "com sinais de risco".
- **Lembrete:** marque ⏰/★ e receba uma notificação X minutos antes do encerramento previsto, mesmo com a aba fechada (`chrome.alarms`).
- **Modo Leilão:** botão "Ativar rastreio" durante o pregão. Apita quando faltam N lances para o teto, quando passa do teto (som crítico), quando o lance chega num valor escolhido e 1 minuto antes do encerramento previsto. Também envia notificação do sistema, muda o título da aba e mostra gráfico e ritmo dos lances.
- **Modo compacto:** uma barra com lance, teto, lances restantes e score, colorida pela situação.
- **Comparador:** vários veículos lado a lado, com o melhor/pior de cada item destacado, edição de FIPE/teto/conserto na tabela e exportação para CSV.
- **Relatório:** página para imprimir/salvar em PDF ou copiar um resumo para o WhatsApp.
- **Assistente de IA, em três modos** (Configurações › IA): veredito, riscos, teto sugerido, checklist de vistoria, comparação com os lotes salvos, ranking no comparador e parecer no relatório.
  - **Sem chave (padrão):** copia uma pergunta pronta com os dados do lote e abre o ChatGPT, o Gemini ou o Claude. Basta colar (Ctrl+V). A extensão não envia nada por conta própria.
  - **IA do Leilômetro (em breve):** resposta dentro do painel, com cota grátis diária, via `leilometro-api`. Permissão opcional.
  - **Chave própria (avançado):** OpenAI ou Gemini, cobrado na sua conta.
- **Dados locais:** lotes, anotações e alertas ficam no navegador (`chrome.storage.local`), com backup/importação em JSON.

Atalho: `Ctrl+Shift+L` abre/fecha o painel.

## Stack

| Camada | Tecnologia | Por quê |
|---|---|---|
| Plataforma | Extensão Chrome **Manifest V3** (`manifest.json`) | Exigência da Chrome Web Store; service worker no lugar de página de fundo persistente |
| Interface no site do leilão | Content scripts em JS puro + CSS injetado (`content/`, `styles.css`) | Roda dentro do `leilo.com.br`; sem framework, a injeção fica leve e simples |
| Background | Service worker clássico com `importScripts` (`background.js`) | Badge, notificações, alarmes e chamadas de IA; reaproveita os mesmos arquivos de `lib/` dos content scripts |
| Módulos compartilhados | Namespace `globalThis.LM` (`lib/*.js`) | Vários scripts dividem código sem bundler; os mesmos arquivos exportam via `module.exports` para os testes em Node |
| Páginas da extensão | HTML + JS estáticos (`popup/`, `options/`, `compare/`, `report/`, `welcome/`) + `ui/pages.css` | Páginas simples que leem/gravam direto no `chrome.storage` |
| Armazenamento | `chrome.storage.local` (lotes, estado do painel, IA) e `chrome.storage.sync` (configuração) | Sem backend próprio; `storage.onChanged` mantém as telas sincronizadas |
| Fonte de dados | API pública `api.leilo.com.br/v1/lote/by-id/<uuid>`, com fallback de DOM e JSON-LD (`lib/api.js`, `content/scrape.js`) | A API é mais estável que classes CSS que mudam a cada redesign do site |
| Som | Web Audio API (`lib/sound.js`) | Tons de alerta gerados por código, sem arquivos de áudio |
| IA (opcional) | OpenAI Chat Completions, Google Gemini `generateContent` ou `leilometro-api` (`lib/ai.js`) | Chave própria ou cota gerenciada; todas as chamadas passam pelo service worker |
| Testes / CI | `node:test` + GitHub Actions em Node 22 (`tests/`, `.github/workflows/ci.yml`) | Zero dependências; os testes usam uma resposta real da API (`docs/amostra-api-lote.json`) |
| Empacotamento | `scripts/empacotar.mjs` (ZIP escrito à mão com zlib + CRC32) | Gera o zip da loja com caminhos usando "/", sem dependências |

## Arquitetura

```mermaid
flowchart LR
  Site["leilo.com.br (página do lote)"] --> CS["Content scripts (painel, Modo Leilão, assistente)"]
  CS -->|"busca o lote"| API["api.leilo.com.br"]
  CS -->|"runtime.sendMessage"| SW["Service worker (background.js)"]
  CS <-->|"lê / grava"| ST[("chrome.storage")]
  Pages["Popup, Opções, Comparador, Relatório"] <-->|"lê / grava"| ST
  ST -->|"storage.onChanged"| SW
  SW --> Chrome["Badge, notificações, alarmes"]
  SW -->|"opcional"| AI["OpenAI / Gemini / leilometro-api"]
```

O content script fala com o service worker por mensagens de mão única; o popup e as outras páginas não mandam mensagem para ele: gravam no `chrome.storage` e o service worker reage ao `storage.onChanged`. Diagramas completos (componentes, fluxos de usuário, sequência de mensagens, modelo de armazenamento, máquina de estados do Modo Leilão): [docs/architecture.pt-BR.md](docs/architecture.pt-BR.md).

## Permissões e privacidade

| Permissão | Para que serve |
|---|---|
| `storage` | Guardar lotes, anotações e configurações no navegador |
| `notifications` | Avisos do Modo Leilão e lembretes de encerramento |
| `alarms` | Disparar o lembrete X minutos antes do encerramento, mesmo com a aba fechada |
| Host `*.leilo.com.br` | Ler o lote aberto e consultar a API do site |
| Opcionais: `api.openai.com`, `generativelanguage.googleapis.com`, `leilometro-api.onrender.com` | Só pedidas se você ativar a IA com chave própria ou a IA do Leilômetro. O modo sem chave não pede nada |
| `externally_connectable` (`www.leilometro.com.br`) | Permite ao site detectar se a extensão está instalada (`leilometro_ping` devolve só a versão) |

Lotes e anotações ficam no navegador. Nenhum dado é enviado a servidores do Leilômetro; a única saída é para o provedor de IA que você escolher, e só quando você usa o assistente. Textos da loja e justificativas: [docs/CHROME_WEB_STORE.md](docs/CHROME_WEB_STORE.md).

## Como rodar

### Pré-requisitos

- Google Chrome (ou outro navegador Chromium que carregue extensões MV3).
- Node.js 22 para rodar os testes e gerar o pacote da loja (mesma versão do CI). Não há `package.json` nem nada para `npm install`.

### Instalar em modo desenvolvedor

1. Baixe ou clone este repositório.
2. Abra `chrome://extensions/` e ative o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione a pasta do repositório.
4. Se a versão da Chrome Web Store estiver instalada, desative-a para não haver dois painéis.
5. Abra um lote, por exemplo `https://leilo.com.br/lote/<id>/`.

### Variáveis de ambiente

Nenhuma. A extensão não tem build e não lê variáveis de ambiente. Chaves de IA (opcionais) são digitadas pelo usuário em **Configurações › IA** e ficam no `chrome.storage.local` daquele navegador.

### Testes

```bash
node --test "tests/*.test.js"
```

Para simular lances no Modo Leilão sem um pregão real, rode no console da página do lote com o rastreio ligado:

```js
localStorage.setItem("lm_debug", "1")
document.dispatchEvent(new CustomEvent("leilometro:simular", { detail: 40000 }))
```

### Empacotar para a Chrome Web Store

```bash
node scripts/empacotar.mjs   # gera dist/leilometro-<versão>.zip
```

## Estrutura do projeto

```text
.
├── manifest.json          # Manifest V3: content scripts, service worker, permissões
├── background.js          # Service worker: roteador de mensagens, badge, notificações, alarmes, IA
├── content/               # Roda no leilo.com.br
│   ├── scrape.js          #   detecção da rota + coleta (API → DOM → JSON-LD)
│   ├── panel.js           #   painel flutuante (render, edições, persistência)
│   ├── live.js            #   Modo Leilão (MutationObserver + polling, alertas)
│   ├── assistant.js       #   balão do assistente de IA
│   └── main.js            #   inicialização, observador de rota da SPA, Ctrl+Shift+L
├── lib/                   # Módulos em globalThis.LM (também carregados nos testes em Node)
│   ├── calc.js            #   regras de cálculo, score, KM/ano, sinais de atenção (sem DOM)
│   ├── api.js             #   cliente da API do leilo.com.br → snapshot
│   ├── storage.js         #   esquema do chrome.storage, fila de gravação, migrações, backup
│   ├── ai.js              #   modos de IA e adaptadores OpenAI/Gemini/servidor (só no service worker)
│   ├── prompt.js          #   prompts compartilhados + modo sem chave
│   ├── sound.js           #   sons de alerta com Web Audio
│   └── util.js            #   formatação, escape de HTML, mini-markdown
├── popup/                 # Lista de lotes salvos
├── options/               # Configurações: cálculo, alertas, IA, dados/backup
├── compare/               # Comparador (tabela, CSV, ranking por IA)
├── report/                # Relatório imprimível
├── welcome/               # Boas-vindas (abre ao instalar)
├── ui/pages.css           # Estilo das páginas da extensão
├── styles.css             # Estilo do painel injetado
├── tests/                 # Testes com node:test
├── scripts/empacotar.mjs  # Gera o zip da Web Store
└── docs/                  # Textos da loja, amostra da API, arquitetura, design system
```

Quando o site mudar o layout, veja `DIAGNOSTICO_LEILO.md` (seletores) e `content/scrape.js`.

## Documentação

- [Arquitetura](docs/architecture.pt-BR.md) — componentes, fluxos, sequência de mensagens, modelo de armazenamento, trade-offs
- [Design system](docs/design-system.pt-BR.md) — cores, tipografia, componentes, acessibilidade
- [Guia da Chrome Web Store](docs/CHROME_WEB_STORE.md) — textos da ficha, justificativas de permissão, formulário de privacidade
- [Diagnóstico do site](DIAGNOSTICO_LEILO.md) — rota, API e seletores do leilo.com.br
- [Plano de melhorias](PLANO_MELHORIAS.md) — plano por fases e status atual
- [Amostra da API](docs/amostra-api-lote.json) — resposta real de um lote, usada nos testes

## Roadmap

Do status em [PLANO_MELHORIAS.md](PLANO_MELHORIAS.md), ainda pendente:

- [ ] Enviar a v1.1.0 para a Chrome Web Store (passo manual)
- [ ] FIPE automática usando `infocarFipeCodigo` (hoje o usuário pode precisar digitar)
- [ ] Registrar o valor de arremate quando o lote encerrar (depende dos valores de `situacao` após o encerramento)
- [ ] Selos de score na listagem do leilo.com.br
- [ ] Outros leiloeiros (cada um precisa de diagnóstico próprio de rota/seletores/API)
- [ ] Modo IA do Leilômetro está marcado como "em breve" na interface

## Licença

Não há arquivo `LICENSE` neste repositório. Texto original: este projeto é para uso pessoal e profissional de arrematantes; consulte os termos de uso na [landing page](https://leilometro.com.br).

## Autor

**Paul Pessoa** — Frontend Engineer, Brasil
[GitHub](https://github.com/paulpessoa) · [LinkedIn](https://linkedin.com/in/paulmspessoa)
