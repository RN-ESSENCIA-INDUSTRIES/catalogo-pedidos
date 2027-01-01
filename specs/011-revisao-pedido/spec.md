# 011 — Revisão minimalista de pedido, sem dados pessoais na primeira etapa

31/12/2026 — Solicitação do proprietário: melhorar a distribuição de "Meu pedido" no catálogo, com aspecto minimalista, e não mostrar os dados do usuário ao revisar os itens.

## Alcance
- Em revisão, mostrar produtos agrupados, variante, tamanho, quantidade editável, preços por unidade e linha, resumo comercial e total. Nenhum campo de nome, telefone ou observação deve estar visível ou acessível nessa etapa.
- A ação Continuar abre a etapa Dados para envio, com os campos existentes; preserva carrinho e total e permite retornar à revisão sem perda. Somente a ação de envio já existente inicia a reserva; continuar não reserva nem envia. A simulação permanece fictícia e os campos TEST somente leitura.
- Pedido vazio: exibir o estado vazio e retorno ao catálogo; ocultar resumo zero, continuar, envio e limpar.
- Móvel: hierarquia clara e controles utilizáveis, sem fundo branco sobre o modo escuro, sem sobreposição ou scroll horizontal. Desktop: lista e resumo em colunas quando houver espaço. Contraste, estado de foco, animações discretas e respeito à preferência de movimento reduzido.
- Não alterar cálculos, regras de preço, estoque, reserva, backend, autenticação, credenciais, conteúdo de catálogo nem serviços reais. Não afirmar que reserva simulada equivale a pagamento/finalização comercial.

## Aceitação
Quatro cenários móvel/escritório × claro/escuro: revisão sem dados pessoais, edição de quantidade, continuar, visibilidade de dados somente no envio, voltar sem alterar totais e voltar ao catálogo. Em TEST, comprovar que continuar não cria reserva, aviso de atualização continua visível durante ambas as etapas, envio simulado mantém validação de faltantes e pedido vazio não mostra ações inválidas. Regressão visual e funcional existente sem falhas.
