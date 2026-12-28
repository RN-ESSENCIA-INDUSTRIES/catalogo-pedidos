# US-008 — Pedidos simulados y faltantes por variante

Un pedido enviado desde el carrito TEST aparece como reservado en Pedidos / faturamento durante la misma carga de la página. Su ficha conserva modelo, color, talla, cantidad y total calculado en el carrito. Identificador y nombre exclusivamente ficticios.

Si una variante tiene menos unidades disponibles que las solicitadas, el aviso identifica modelo, color, talla, cantidad solicitada y disponible. Se suma la demanda de las líneas de una misma variante antes de validar. Un faltante conserva el carrito completo y no crea una reserva parcial. El pedido exitoso aumenta únicamente la reserva ficticia, no la cantidad física. No se suma a los pagos. Recargar restaura todos los datos de prueba.
