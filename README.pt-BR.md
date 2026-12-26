[English](README.md) | **Português**

# Leilômetro, extensão para Chrome

Extensão Chrome (Manifest V3) para quem dá lances em leilões de veículos no Brasil. Na página de um lote do [leilo.com.br](https://leilo.com.br) ela mostra quanto custa arrematar, o maior lance que ainda mantém a margem desejada, a quilometragem por ano e sinais de atenção, e pode acompanhar o pregão com som e notificação.

- Chrome Web Store: [instalar](https://chromewebstore.google.com/detail/oifmcimfbbbjenddghinhddmmihfolpi/)
- Site: [leilometro.com.br](https://leilometro.com.br)
- Documentação: [Notas de arquitetura (EN)](docs/SYSTEM_DESIGN.md) · [Arquitetura](docs/architecture.pt-BR.md) · [Design system](docs/design-system.pt-BR.md) · [Changelog](CHANGELOG.md)

## Capturas

Páginas da extensão carregada a partir deste repositório, preenchidas com a amostra dos testes e um segundo veículo fictício:

![Comparador](docs/screenshots/extension-compare.png)

| Relatório | Popup |
|---|---|
| ![Relatório](docs/screenshots/extension-report.png) | ![Popup](docs/screenshots/extension-popup.png) |

Site:

| Desktop | Celular |
|---|---|
| ![Site no desktop](docs/screenshots/site-desktop.png) | <img src="docs/screenshots/site-mobile.png" alt="Site no celular" width="260"> |

## O que faz

- Custo no leilão: lance, comissão e taxas do lote, lidos da API pública do site.
- Preço limite: o maior lance que ainda deixa a margem desejada depois de comissão, taxas, conserto, documentação e IPVA.
- Teto pessoal opcional, score de oportunidade (0 a 100) e classificação de KM por ano.
- Sinais de atenção: lote sem vídeo, sem chave, sem laudo cautelar, laudo reprovado ou com observações.
- Modo Leilão: acompanha os lances e avisa com som, notificação e título da aba.
- Lembrete antes do encerramento de um lote salvo, mesmo com a aba fechada.
- Comparador com exportação em CSV e relatório para impressão.
- Mais leiloeiros (beta, desligados por padrão): ligue Copart, VIP Leilões, Guariglia, Sodré Santoro ou Freitas no popup para ter o painel nos lotes de lá, lendo só a página aberta. Veja [docs/LEILOEIROS.md](docs/LEILOEIROS.md), com os termos de uso dos sites.
- Assistente de IA: por padrão copia uma pergunta com os dados do lote e abre o ChatGPT, o Gemini ou o Claude; opcionalmente chama OpenAI ou Gemini com a sua chave.

## Stack

JavaScript puro, sem build e sem dependências npm, Chrome Manifest V3, `chrome.storage`, `chrome.alarms`, Web Audio, testes com `node:test`, GitHub Actions.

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
  SW -->|"opcional"| AI["OpenAI / Gemini"]
```

Diagramas completos (componentes, fluxos de usuário, sequência de mensagens, modelo de armazenamento, máquina de estados do Modo Leilão) em [docs/architecture.pt-BR.md](docs/architecture.pt-BR.md) e notas de arquitetura (em inglês) em [docs/SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md).

## Como rodar

1. Clone o repositório.
2. Abra `chrome://extensions/` e ative o Modo do desenvolvedor.
3. Clique em "Carregar sem compactação" e selecione a pasta.
4. Desative a versão da loja, se instalada, para não haver dois painéis.
5. Abra um lote, como `https://leilo.com.br/lote/<id>/`. `Ctrl+Shift+L` abre e fecha o painel.

Testes (Node 22, como na CI):

```bash
node --test "tests/*.test.js"
```

Para simular um lance no Modo Leilão sem pregão real, com o rastreio ligado, rode no console da página do lote:

```js
localStorage.setItem("lm_debug", "1")
document.dispatchEvent(new CustomEvent("leilometro:simular", { detail: 40000 }))
```

Empacotar para a Chrome Web Store (gera `dist/leilometro-<versão>.zip`):

```bash
node scripts/empacotar.mjs
```

Textos da ficha da loja e justificativas de permissão: [docs/CHROME_WEB_STORE.md](docs/CHROME_WEB_STORE.md).

## Permissões e privacidade

| Permissão | Para que serve |
|---|---|
| `storage` | Lotes, anotações e configurações, guardados no navegador |
| `notifications` | Avisos do Modo Leilão e lembretes |
| `alarms` | Lembrete antes do encerramento de um lote salvo |
| Host `*.leilo.com.br` | Ler o lote aberto e consultar a API do site |
| `scripting` | Registra o painel nos leiloeiros que você liga |
| Opcionais: os cinco leiloeiros acima | Pedidas uma a uma, só quando você liga o site no popup |
| Opcionais: `api.openai.com`, `generativelanguage.googleapis.com` | Pedidas só quando você salva a sua própria chave de API |
| `externally_connectable` (`www.leilometro.com.br`) | Permite ao site saber se a extensão está instalada |

A extensão não envia nada a servidores do projeto. No modo de IA sem chave, a pergunta vai para o chat que você escolher: é copiada para a área de transferência e, no ChatGPT e no Claude, perguntas curtas também vão na URL, ou seja, chegam ao site quando a aba abre. Perguntas com as suas anotações nunca vão na URL.

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `manifest.json`, `background.js` | Manifest e service worker |
| `lib/` | Regras de cálculo, leitura da API do site, armazenamento, prompts, adaptadores de IA |
| `content/` | Painel injetado na página do lote, Modo Leilão, assistente |
| `popup/`, `options/`, `compare/`, `report/`, `welcome/` | Páginas da extensão |
| `tests/` | Testes unitários |
| `docs/amostra-api-lote.json` | Resposta da API usada nos testes, com dados de empresa e contato substituídos |

## Estado e próximos passos

A versão 1.1.0 está publicada na Chrome Web Store (página da loja atualizada em 14/10/2026). As versões 1.2.0 a 1.4.0 estão neste repositório e ainda não foram enviadas; veja o [CHANGELOG.md](CHANGELOG.md).

Próximos passos:

- Enviar a versão 1.4.0 para a loja.
- Testar a leitura pelo DOM e o Modo Leilão.
- Tirar a chave de IA do alcance dos content scripts.
- Pedir autorização por escrito à Copart e à Sodré Santoro antes de incluí-las no pacote da loja.
- Suportar outros leiloeiros.

O site suportado é o leilo.com.br; os outros leiloeiros estão em beta. A leitura pelo DOM em `content/scrape.js` depende de classes que mudam quando o site é redesenhado. A extensão é apoio à decisão: leia o edital e vistorie o veículo.

## Licença

Ainda sem arquivo de licença. O projeto é para uso pessoal e profissional de arrematantes.

Autor: [Paul Pessoa](https://github.com/paulpessoa)
