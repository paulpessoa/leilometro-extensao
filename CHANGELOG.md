# Changelog

Mudanças da extensão Leilômetro, do ponto de vista de quem usa.

## 1.4.0 (ainda não publicada)

### Novo

- Mais leiloeiros (beta, desligados por padrão): VIP Leilões, Guariglia, Sodré Santoro e Freitas. Ligue cada um no popup. Detalhes em [docs/LEILOEIROS.md](docs/LEILOEIROS.md).
- Taxas e comissão lidas do lote na Guariglia, na Freitas e na Sodré Santoro. Na VIP elas não aparecem na página, e o painel avisa.
- Sinais novos: problemas citados na descrição do lote, leilão encerrado e taxas fora da página.

### Corrigido

- Textos do painel escuros demais em sites que mudam a cor de todos os elementos.

## 1.3.0 (ainda não publicada)

### Novo

- Copart (beta, desligada por padrão): ligue no popup da extensão e o painel aparece nos lotes de copart.com.br. Lê só a página aberta, sem clicar nem dar lance. Detalhes e termos de uso em [docs/COPART.md](docs/COPART.md).
- Lista "Lido na página", com "não encontrado" no que o site não mostra.
- Taxas estimadas pela tabela da Copart, por pátio e porte do veículo.
- Aviso ao lado do preço limite: ele usa a FIPE cheia, e carro de leilão costuma revender por menos.
- Lance e taxas do leilão podem ser digitados, e há um custo de transporte (padrão R$ 0) no painel e nas configurações.

### Mudou

- Nova permissão `scripting`, sem aviso do Chrome, e acesso opcional a copart.com.br, pedido só quando você liga.

## 1.2.0 (ainda não publicada)

### Novo

- Assistente de IA sem chave, agora o modo padrão: copia a pergunta com os dados do lote e abre o ChatGPT, o Gemini ou o Claude.
- Seletor de modo de IA nas configurações (sem chave ou chave própria) e escolha do chat.
- Comparador e relatório também funcionam sem chave.

### Corrigido

- A opção de incluir anotações nas perguntas à IA vale para os dois modos e fica sempre visível.
- Anotações nunca vão no endereço do chat de IA, só pela área de transferência.
- Anotação digitada logo antes de trocar de lote não se perde nem cria um registro vazio.
- Lembrete atrasado (navegador fechado) não avisa sobre lote já encerrado.
- Lotes de imóveis não recebem mais avisos de veículo (chave, vídeo, laudo).
- Comparador não destaca como melhor uma célula sem valor.
- Quando o site não responde, a leitura pela página não apaga dados já salvos do lote.
- O painel não é montado em duplicidade.
- "Comparar com meus salvos" avisa quando não há outro lote.
- Texto do alerta quando falta um lance.
- Importação de backup valida o conteúdo do arquivo.
- Exportação CSV não gera fórmulas a partir de textos.

### Mudou

- A extensão não carrega mais fontes do Google Fonts; usa as fontes do sistema.
- Textos de privacidade das telas revistos.
- Mesmas permissões da versão 1.1.0.

## 1.1.0 (14/10/2026)

- Suporte ao endereço atual dos lotes no leilo.com.br.
- Preço limite descontando a comissão; custo no leilão conferindo com o total do site.
- Modo Leilão com alertas sonoros, notificações e lembrete antes do encerramento.
- Sinais de atenção, comparador, relatório e assistente de IA com chave própria.

## 1.0.1 e 1.0.0

- Primeiras versões: painel de análise na página do lote.
