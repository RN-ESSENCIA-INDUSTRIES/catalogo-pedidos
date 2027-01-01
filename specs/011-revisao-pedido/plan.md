# Plano 011

- Manter index.html como fonte revisada nas branches de desenvolvimento e TEST; criar duas etapas de UI sem modificar as funções de cálculo, checkout e integração.
- CSS estritamente escopado a #pedido; reutilizar tema, seletores e componentes existentes. Mover o resumo a uma coluna lateral no desktop e mantê-lo após itens no móvel; sem barra que tape conteúdo.
- Manter customerName/Phone/Notes no DOM apenas na etapa de envio, ocultados semanticamente com hidden na revisão. Atualizar o marcador de hash de fonte no build fiel e a âncora do aviso de atualização.
- Adicionar verificações sintéticas de estado vazio, revisão/envio, volta, reserva e layout nos testes existentes; CI Chromium e verificador. Promover somente a TEST após passarem, preservar main e dados comerciais.
