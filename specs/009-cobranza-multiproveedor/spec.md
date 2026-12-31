# US-009 — Cobranza multiproveedor configurable por tienda (Brasil)

Estado: requisito de producto solicitado por el propietario; diseño pendiente de implementación y validación.

## Objetivo

El catálogo debe poder comercializarse para tiendas independientes. Cada tienda elige su propia institución bancaria brasileña y cuenta de recepción elegible (CPF/cuenta corriente de persona física o CNPJ/cuenta de persona jurídica), en lugar de depender de una cuenta central o un proveedor obligatorio. Los fondos corresponden a la tienda. No se presupone que todas las cuentas tengan acceso a API de cobranza. Las instituciones brasileñas distintas de bancos sólo se incorporarían si el propietario las admite y se comprueba su elegibilidad.

La tienda debe poder habilitar Pix, links de tarjeta de crédito y débito y boleto bancario conforme a las modalidades soportadas por su institución. Todas dependen de una misma versión final del pedido y de una cotización visible al cliente. La política de precio por instrumento y número de cuotas es independiente de la institución y configurable por tienda.

## Criterios de aceptación

- CA1. Configuración por tienda, aislada, con institución y tipo de cuenta elegible. Mostrar capacidades verificadas: generación de cobranza identificada, consulta, confirmación, devolución. Estado simulado sin secretos en TEST. Desactivar proveedores sin integración validada.
- CA2. Cuando el banco no ofrece API para el tipo de cuenta, permitir un modo manual de cobro Pix de la tienda (clave/QR conforme a su servicio bancario), con comprobante opcional y conciliación humana verificable, nunca pago automático por una imagen. En TEST solamente datos inventados y QR no pagable.
- CA3. La cobranza automatizada se genera por el importe definitivo del pedido tras resolver faltantes y aprobar los cambios del cliente. Vincular cada cobranza a tienda, versión del pedido e identificador del proveedor. Si cambia el pedido, invalidar la cobranza anterior cuando corresponda y verificar pagos tardíos; nunca duplicar un cobro. El cliente aprueba las condiciones de pago y autoriza la operación en el canal de pago correspondiente.
- CA4. Confirmar pago mediante notificación autenticada y/o consulta a la API de la institución, conciliando importe, identificador de la cobranza, cuenta/tienda y estado. Rechazar notificaciones duplicadas, alteradas, de otra tienda o con importe divergente. Verificar comportamiento en fallos y reintentos.
- CA5. Mostrar estado, total y comprobante sólo al cliente autorizado; mostrar diferencia pendiente o devolución si existe un pago previo. Las devoluciones y cambios financieros reales requieren flujo específico de autorización, conciliación y auditoría.
- CA6. La selección del banco no modifica reglas comerciales del pedido, preparación o faltantes. La integración reside en servidor con credenciales aisladas fuera del HTML, logs, repositorio y almacenamiento del navegador. La capa pública no autoriza movimientos financieros.
- CA7. Restricción geográfica: Brasil, BRL y cuentas brasileñas. Elegibilidad CPF/CNPJ y tarifas se comprueban por institución y modalidad antes de habilitar cualquier conector.

- CA8. Las modalidades habilitadas independientemente por tienda serán Pix, link de crédito, link de débito y boleto, según capacidades verificadas. Boleto conserva vencimiento, identificador y estado de compensación; débito se considera pago en una sola vez salvo modalidad expresamente soportada. El contrato de adaptadores distingue la creación de un cobro y su confirmación para cada modalidad.
- CA9. El administrador autorizado define porcentajes de recargo o descuentos por medio de pago y número de cuotas, dentro de las opciones de la institución. La cotización registra importe base, porcentaje, importe de recargo/descuento, total definitivo, número de cuotas y valor de cada cuota, además de eventuales cargos externos efectivamente aplicables. Cálculos en centavos de BRL, sin redondeo acumulado; si el total no divide exactamente, distribuir la diferencia de centavos de forma determinista. Una modificación posterior de la tabla de precios no cambia una cotización ya aprobada. Los recargos se aplican una vez al total base según la configuración de ese plan, no se multiplican nuevamente por la cantidad de cuotas.
- CA10. Ejemplo explícito del propietario: pedido R$ 200,00, crédito en 2 cuotas con recargo de tienda de 5% sobre el total, recargo R$ 10,00, cobranza R$ 210,00 en 2 cuotas de R$ 105,00. Al generar el link se solicita 2 cuotas sin intereses adicionales, siempre que el proveedor realmente permita esa condición. Si la institución añade un costo al cliente o presenta un importe diferente, se informa y requiere nueva aprobación; no anunciar "sin juros" omitiendo el recargo de tienda. Si el recargo es 0%, 2 cuotas de R$ 100,00. Las tasas bancarias de liquidación a la tienda son independientes de lo cobrado al consumidor y no se confunden con la cotización.
- CA11. Cuando no existe API o automatización validada, tras aprobar la cotización mostrar al funcionario las instrucciones para generar manualmente el link de pago en la institución elegida (importe exacto, medio y número de cuotas; boleto con vencimiento). El funcionario autorizado puede registrar enlace HTTPS de proveedor admitido y asociarlo a la cotización vigente y pedido; no almacenar números de tarjeta ni códigos de seguridad. El cliente ve el valor total y condiciones antes de abrir el enlace. Un link pegado, un comprobante o un boleto emitido no confirman pago. La confirmación manual exige conciliación verificable con el banco y auditoría de quién la efectuó, y la automática exige evidencia autenticada. El sistema no presume que un enlace manual reproduce los importes hasta validación del funcionario.
- CA12. Probar en TEST generación de cotización por medio y cuotas, regla por tienda, redondeos, cambios de pedido con faltantes, precio congelado, link inválido o duplicado, importe divergente, pagos pendientes y confirmación idempotente, sin links cobrables ni datos reales. No habilitar métodos que el proveedor no admite.

## Fuera de alcance de esta sesión

Registro de instituciones, vinculación de cuentas reales, pagos, devoluciones, permisos, credenciales o infraestructura comercial. No hay API de producción autorizada. El nombre de roles, aprobación de devoluciones y disponibilidad por banco son pendientes. Pix Cobrança para pedidos individuales se distingue de Pix Automático de pagos recurrentes.

## Fuentes de referencia

- Banco Central, elegibilidad de cuentas Pix: https://www.bcb.gov.br/meubc/faqs/p/quem-pode-fazer-o-pix
- Banco Central, modalidades Pix Cobrança (QR estático y servicios contratables): https://bcb.gov.br/meubc/faqs/p/pix-cobranca
- Banco Central, posibles tarifas CPF/CNPJ: https://www.bcb.gov.br/meubc/faqs/p/quanto-o-cidadao-paga-para-usar-o-pix y https://www.bcb.gov.br/meubc/faqs/p/quanto-a-pessoa-juridica-paga-para-usar-o-pix
- Ejemplo de API bancaria con cobros inmediatos, consulta, devoluciones y webhook: https://developers.inter.co/docs/introducao/nossas-apis (Inter Empresas; no extrapolar a CPF).

- Ley brasileña 13.455/2017, diferenciación de precios por plazo/instrumento: https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2017/lei/l13455.htm
- Senacon, orientación sobre informar condiciones, número de cuotas y total: https://www.gov.br/mj/pt-br/assuntos/arquivos-imprensa/senacon/cartilha-black-friday-senacon-2025#page=9
- Ejemplos de capacidades dependientes del proveedor (no implican habilitación): https://developers.inter.co/duvidas-frequentes y https://www.mercadopago.com.br/developers/pt/docs/linx/configure-payment-method

## US-009a — Cotización ficticia en centavos

El contrato de referencia recibe una versión definitiva de pedido con faltantes resueltos y dos configuraciones confiables del mismo ámbito: política de la tienda y capacidades sintéticas del proveedor. Sólo emite una cotización para una combinación explícita en ambas configuraciones. Pix, débito y boleto se modelan a una cuota en este incremento. El límite técnico de 120 cuotas evita asignaciones sin cota y no expresa capacidad comercial de ninguna institución.

Aplicar puntos básicos con signo sobre el total base una sola vez. Redondear al centavo más próximo, con medios centavos alejándose de cero, y repartir el remanente comenzando por las primeras cuotas. Rechazar importes inseguros, no positivos o que impliquen cuotas sin valor. La salida congela datos del pedido, política, capacidad y desglose. Un cambio de configuración no altera cotizaciones ya emitidas. El consumidor futuro debe comprobar ámbito, estado, versión e importe del pedido antes de usar una cotización. Cargos externos, vencimientos, aprobación del cliente y ejecución de cobros pertenecen a incrementos posteriores.

## US-009b · Aprobación de faltantes en una versión del pedido

Para un pedido ficticio en preparación, registrar por línea cuántas unidades originales están verificadas. Las unidades que faltan se explican mediante retiro, sustitución por una variante distinta, o una combinación de ambos. Sólo se admite una alternativa por línea en este incremento. Identificar línea y variante por ID estable. Preservar el precio de las unidades originales y mostrar cantidades, precio de alternativa y total anterior y propuesto en centavos. Los precios de sustitución proceden del fixture de la tienda. Rechazar variantes de otro ámbito, cantidades sin resolver, duplicados y totales inseguros. Las alternativas no se ofrecen como unidades ya reservadas.

Un cliente autenticado y vinculado al pedido de esa tienda y organización debe aprobar la propuesta exacta. El cálculo liga su consentimiento a la versión del pedido, la revisión de la propuesta y el contenido presentado. Una propuesta modificada, un pedido cerrado o un cliente de otro pedido no permiten avanzar. Tras la aprobación, construir una nueva versión ficticia definitiva apta para cotizar mediante US-009a si conserva piezas. Si se retiran todas, devolver un resultado ficticio cancelado que impide cotizar. El cálculo no escribe en el pedido ni realiza transiciones persistentes. Quedan pendientes el control concurrente del pedido, autorización de operadores, reserva de sustituciones, integración del consentimiento persistente y cobro idempotente.

## US-009c · Intento ficticio tras aprobar la cotización

El cliente autorizado aprueba una cotización concreta del pedido definitivo. Vincular el consentimiento al ámbito, pedido, versión, cliente actual y términos exactos de la cotización (total, cuotas, ajustes y versiones). El servicio de referencia recibe identidad, titularidad, pedido y cotización de fuentes confiables de prueba. La huella usa una revisión de titularidad emitida en servidor, independiente del identificador de cliente y renovada al reasignar el pedido. Una aprobación de faltantes por sí sola no sustituye la de la cotización. Una versión antigua o un importe distinto requiere nueva revisión.

Registrar un intento pendiente exclusivamente en memoria. El reintento exacto con la misma clave devuelve el intento previo. Cambiar su contenido con la misma clave se rechaza. Un segundo intento para el mismo pedido queda bloqueado incluso si cambian la clave o la versión, mientras exista un intento pendiente. La clave se acota a organización y tienda. El resultado contiene únicamente los campos de la cobranza simulada y omite el identificador del cliente. La confirmación bancaria, expiración, cancelación, almacenamiento transaccional y conciliación de estados siguen pendientes. Este incremento no genera links, no cobra y no llama a adaptadores.

## US-009d · Cancelación explícita de un intento ficticio

El titular autenticado puede cancelar un intento pendiente del mismo ámbito, pedido, versión y revisión de titularidad. La decisión de cancelar identifica el intento y los términos que se revisaron. El registro conserva importe, cuotas e identificadores de la operación; cambia sólo a `cancelled-simulation` y libera el bloqueo del pedido. Una repetición exacta conserva el resultado y nunca libera el bloqueo de un intento posterior. Un cambio de titular o versión requiere reconciliación antes de liberar un intento anterior.

La misma clave de creación conserva el resultado cancelado. Una clave de creación nueva exige aprobar una cotización con términos identificados por una huella nueva. Rechazar la reutilización de la cotización cancelada. La transición vive en una instancia de prueba con fixtures, sin reloj ni llamadas de red. Quedan pendientes duración y vencimiento, confirmación del proveedor, almacenamiento transaccional y conciliación.
