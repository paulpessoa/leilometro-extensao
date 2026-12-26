# Suporte à Copart (beta)

Como a extensão lê um lote de `copart.com.br/lot/<número>`, o que ela não faz e como manter.

```mermaid
flowchart LR
  P["Popup: Ligar na Copart"] -->|"chrome.permissions.request"| U["Você aceita o aviso do Chrome"]
  U --> R["lib/sites.js registra os content scripts"]
  R --> T["Página do lote que você abriu"]
  T -->|"rótulo + valor ao lado"| L["lib/leitura.js e lib/copart.js"]
  L --> C["lib/calc.js: custo, preço limite, sinais"]
  C --> D["Painel"]
  L -. "campo ausente" .-> N["'não encontrado' ou campo para digitar"]
```

## Por que é opcional

Um host novo em `host_permissions` faz o Chrome desativar a extensão de quem já usa até a pessoa aceitar a nova permissão. Por isso `*.copart.com.br` está em `optional_host_permissions`: quem não liga a Copart não percebe diferença.

## O que ela lê

Só o texto já desenhado na aba aberta. A leitura procura o **rótulo** (por exemplo `Lance atual`) e pega o valor ao lado. Não usa classe CSS, então resiste melhor a mudanças visuais. Rótulos fora da lista são ignorados, assim como cabeçalho, rodapé, menus, formulários e botões, onde ficam os dados da conta.

O que ela **não** faz: abrir outras páginas, chamar a API da Copart, clicar, dar lance, passar por login ou CAPTCHA, ler conta, cartão ou outros participantes.

| Situação | O que o painel mostra |
|---|---|
| Campo ausente | "não encontrado" na lista "Lido na página" |
| KM ausente (comum nos lotes de leilão) | Campo de KM vazio, para digitar |
| Menos de 6 campos reconhecidos | Aviso de leitura fraca e cálculo com lance, FIPE, ano e KM digitados |
| Venda futura | Sem lance e sem data; o preço limite já é calculado |
| Copart Select (preço fixo) | Preço de venda, sem Modo Leilão |

## Como acrescentar um rótulo

1. Em `lib/copart.js`, inclua o texto em `ROTULOS` (sem acento e em minúsculas).
2. Se for um campo novo, use em `snapshotDaPagina` e `camposLidos`.
3. Acrescente o trecho numa amostra de `tests/amostras/` **sem dados pessoais** e rode `node --test "tests/*.test.js"`.

## Tabela de taxas

`TAXAS`, em `lib/copart.js`, vem do item 9.1 dos "Termos e Condições Gerais de Venda" da Copart (revisão 60, 20/08/2026): comissão de 5%, administração (DSAL) por grupo de pátio e porte do veículo, carregamento e adicionais de alguns comitentes. É uma **estimativa**: confira no lote e digite o valor certo no painel. Quando o pátio ou o porte não é reconhecido, a extensão usa a taxa padrão das configurações e avisa.

Não entram na conta: multa por atraso, diárias de pátio e multa por desistência.

## Limite do cálculo

O preço limite parte da **FIPE cheia** e não desconta a desvalorização por origem em leilão. O painel avisa isso ao lado do valor. Para ser conservador, aumente a margem ou edite a FIPE do lote.

## Termos de uso do site

Os "Termos e Condições Gerais de Venda" da Copart (revisão 60, 20/08/2026) tratam do uso do conteúdo do site na cláusula 47 (uso pessoal; uso comercial depende de consentimento por escrito) e de programas que interfiram no site ou no pregão na cláusula 5.5. Leia antes de usar ou distribuir. Esta extensão só lê a página aberta e não age no site.

## O que falta conferir

- Em 25/12/2026 o painel rodou num lote de leilão real, no Chrome, com o código carregado na página. Falta conferir a extensão instalada, com a permissão dada pelo popup.
- Página com login feito e tela do pregão ao vivo: não foram vistas.
- Site em inglês: os rótulos estão só em português.
