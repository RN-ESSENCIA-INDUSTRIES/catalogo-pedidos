# US-009 — Cobranza Pix configurable por tienda (Brasil)

Estado: requisito de producto solicitado por el propietario; diseño pendiente de implementación y validación.

## Objetivo

El catálogo debe poder comercializarse para tiendas independientes. Cada tienda elige su propia institución bancaria brasileña y cuenta de recepción elegible (CPF/cuenta corriente de persona física o CNPJ/cuenta de persona jurídica), en lugar de depender de una cuenta central o un proveedor obligatorio. Los fondos corresponden a la tienda. No se presupone que todas las cuentas tengan acceso a API de cobranza. Las instituciones brasileñas distintas de bancos sólo se incorporarían si el propietario las admite y se comprueba su elegibilidad.

## Criterios de aceptación

- CA1. Configuración por tienda, aislada, con institución y tipo de cuenta elegible. Mostrar capacidades verificadas: generación de cobranza identificada, consulta, confirmación, devolución. Estado simulado sin secretos en TEST. Desactivar proveedores sin integración validada.
- CA2. Cuando el banco no ofrece API para el tipo de cuenta, permitir un modo manual de cobro Pix de la tienda (clave/QR conforme a su servicio bancario), con comprobante opcional y conciliación humana verificable, nunca pago automático por una imagen. En TEST solamente datos inventados y QR no pagable.
- CA3. La cobranza automatizada se genera por el importe definitivo del pedido tras resolver faltantes y aprobar los cambios del cliente. Vincular cada cobranza a tienda, versión del pedido e identificador del proveedor. Si cambia el pedido, invalidar la cobranza anterior cuando corresponda y verificar pagos tardíos; nunca duplicar un cobro. El cliente autoriza el pago en su banco.
- CA4. Confirmar pago mediante notificación autenticada y/o consulta a la API de la institución, conciliando importe, identificador de la cobranza, cuenta/tienda y estado. Rechazar notificaciones duplicadas, alteradas, de otra tienda o con importe divergente. Verificar comportamiento en fallos y reintentos.
- CA5. Mostrar estado, total y comprobante sólo al cliente autorizado; mostrar diferencia pendiente o devolución si existe un pago previo. Las devoluciones y cambios financieros reales requieren flujo específico de autorización, conciliación y auditoría.
- CA6. La selección del banco no modifica reglas comerciales del pedido, preparación o faltantes. La integración reside en servidor con credenciales aisladas fuera del HTML, logs, repositorio y almacenamiento del navegador. La capa pública no autoriza movimientos financieros.
- CA7. Restricción geográfica: Brasil, BRL y cuentas brasileñas. Elegibilidad CPF/CNPJ y tarifas se comprueban por institución y modalidad antes de habilitar cualquier conector.

## Fuera de alcance de esta sesión

Registro de instituciones, vinculación de cuentas reales, pagos, devoluciones, permisos, credenciales o infraestructura comercial. No hay API de producción autorizada. El nombre de roles, aprobación de devoluciones y disponibilidad por banco son pendientes. Pix Cobrança para pedidos individuales se distingue de Pix Automático de pagos recurrentes.

## Fuentes de referencia

- Banco Central, elegibilidad de cuentas Pix: https://www.bcb.gov.br/meubc/faqs/p/quem-pode-fazer-o-pix
- Banco Central, modalidades Pix Cobrança (QR estático y servicios contratables): https://bcb.gov.br/meubc/faqs/p/pix-cobranca
- Banco Central, posibles tarifas CPF/CNPJ: https://www.bcb.gov.br/meubc/faqs/p/quanto-o-cidadao-paga-para-usar-o-pix y https://www.bcb.gov.br/meubc/faqs/p/quanto-a-pessoa-juridica-paga-para-usar-o-pix
- Ejemplo de API bancaria con cobros inmediatos, consulta, devoluciones y webhook: https://developers.inter.co/docs/introducao/nossas-apis (Inter Empresas; no extrapolar a CPF).
