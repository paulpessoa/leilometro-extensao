# Outros leiloeiros (beta)

Copart, VIP Leilões, Guariglia, Sodré Santoro e Freitas entram como **sites opcionais**: a pessoa liga cada um no popup e aceita o aviso do Chrome. O funcionamento geral está em [COPART.md](COPART.md); aqui fica o que muda de um site para outro.

```mermaid
flowchart LR
  P["Popup: liga o site"] --> R["lib/sites.js registra os scripts"]
  R --> T["content/scrape-tela.js escolhe o leitor pelo endereço"]
  T --> M["lib/leitura.js: rótulo e valor ao lado"]
  M --> C["lib/copart.js ou lib/leiloeiros.js"]
  C --> D["lib/calc.js e painel"]
```

## O que cada página mostra

Visto em 25/12/2026, sem login, em um a três lotes por site.

| Site | KM | FIPE | Taxas | Data do pregão |
|---|---|---|---|---|
| Copart | Não, nos lotes de leilão | Sim | Tabela dos termos | Sim |
| VIP Leilões | Sim, se informada | Não | Não: estão no edital | Contagem regressiva |
| Guariglia | Sim, se informada | Não | Sim ("Despesas") | Sim |
| Sodré Santoro | Sim | Não | Sim, depois do primeiro lance | Sim |
| Freitas | Não vi | Não | Sim (operacionais e logística) | Sim |

Sem FIPE na página, a pessoa digita o valor e o preço limite aparece na hora.

Limites conhecidos:

- **Guariglia:** alguns vendedores cobram logística à parte (Condições de Venda, item 3.2). O painel usa só as "Despesas" do lote.
- **Sodré Santoro:** as taxas saem de "Comissão + Outros Pagtos" do último lance, menos 5% de comissão. O total bate com o do site naquele lance e pode mudar um pouco em outros valores.
- **Modo Leilão:** relê a tela. Se o site não atualizar o lance sozinho, é preciso recarregar.
- Pregão ao vivo e páginas com login não foram vistos.

## Como incluir outro leiloeiro

1. Em `lib/leiloeiros.js`, copie um dos blocos `criarLeitor` e ajuste `codigoDaUrl`, `campos` e `ler`.
2. Em `lib/sites.js`, inclua o site em `SITES`, e em `manifest.json`, em `optional_host_permissions`.
3. Em `lib/storage.js`, inclua o domínio em `urlDoLeiloeiro` (importação de backup).
4. Crie uma amostra em `tests/amostras/`, **sem dados pessoais**, e um teste em `tests/leiloeiros.test.js`.

## Termos de uso dos sites

Lidos em 25/12/2026. É um resumo, não um parecer jurídico.

| Site | O que encontrei |
|---|---|
| Copart | Cláusula 47: uso pessoal; uso comercial pede consentimento por escrito |
| Sodré Santoro | Termos de Uso: uso estritamente pessoal; distribuição com fins comerciais pede consentimento por escrito |
| VIP Leilões | Nada sobre isso nas partes das condições de venda e da política de privacidade que li |
| Guariglia | Nada sobre isso nas Condições de Venda |
| Freitas | Nada sobre isso em "Como participar" e "Dúvidas" |

Por isso `node scripts/empacotar.mjs --loja` gera um pacote **sem Copart e Sodré Santoro**. Com a autorização em mãos, tire o site de `FORA_DA_LOJA`.
