# US-013 · Avisos de pedidos por WhatsApp condicionados a presencia

## Solicitud del propietario (31/12/2026)
Añadir al Proyect. Catálogo avisos automáticos por WhatsApp sobre pedidos y sus actualizaciones **sólo cuando el cliente no esté online en el sitio web**. Es una idea registrada para implementación posterior, no una autorización de enviar mensajes ahora.

## Comportamiento propuesto
- Cada cambio relevante del pedido genera una notificación interna y persistente para su titular. Ejemplos candidatos: pedido recibido, preparado, faltantes que requieren decisión, pago pendiente/confirmado, despacho/entrega o cancelación. No emitir avisos por cambios internos sin relevancia para el cliente.
- Online significa una sesión autenticada y asociada al titular del pedido, con el catálogo visible y una señal reciente de actividad. Considerar todos los dispositivos/sesiones; no confundir pestaña abandonada o en segundo plano con presencia activa. Usar reloj y expiración del servidor. Propuesta inicial: heartbeat 30 s, expiración 90 s, ajustables tras pruebas; ante error del servicio de presencia, no enviar hasta poder verificar de forma fiable.
- Si está online, mostrar aviso interno (sin envío automático de WhatsApp). Si está offline, encolar un aviso transaccional sólo si tiene número verificado/consentimiento aplicable y habilitación de WhatsApp. Si se conecta antes del despacho, le llega el aviso interno y se suspende WhatsApp. Si lo lee antes del despacho, cancelar el envío redundante. Si una notificación queda sin leer al desconectarse, se propone reevaluar en una espera corta para eventos relevantes; confirmar regla al implementar.
- Verificar presencia, titularidad, consentimiento y vigencia de la actualización otra vez inmediatamente antes del despacho. Mantener deduplicación por organización, pedido, destinatario y versión del evento; idempotencia, reintentos limitados, trazabilidad de estados y agrupación de cambios cercanos para evitar ruido o eventos obsoletos.
- Avisos en portugués con nombre comercial configurable, referencia del pedido, cambio de estado y enlace seguro al pedido; no incluir datos personales innecesarios, información de pago confidencial, ni detalles de otros clientes. El destinatario puede gestionar su preferencia de avisos. Sin marketing ni campañas.
- Conservar por separado las acciones manuales previamente previstas. Integración futura por proveedor oficial de WhatsApp Business y verificación de requisitos de consentimiento, plantillas, entrega y costos antes de activar. No se usan credenciales ni se envían mensajes reales durante desarrollo.

## Criterios mínimos de aceptación
1. Titular activo en cualquier dispositivo: aviso interno, cero WhatsApp automático.
2. Titular offline, acepta notificaciones y evento vigente: un único aviso simulado, con registro.
3. Reconexión o lectura antes del envío: cero WhatsApp automático duplicado.
4. Presencia desconocida, número inválido/no verificado, usuario sin consentimiento, evento obsoleto o pedido de otra tienda/titular: no enviar.
5. Repetición de evento o reintento no duplica; el sistema mantiene auditoría por pedido y aplica política de privacidad.
6. Pruebas aisladas con datos ficticios en TEST; activación real sólo tras completar y autorizar integración.

## US-013a · Clasificación de presencia con datos ficticios

Una instantánea confiable debe corresponder a la organización, tienda y titular del pedido. Para declarar ausencia se exige una lectura explícitamente completa y reciente. La lectura inválida, parcial, futura, caducada o de otro ámbito se clasifica como desconocida. Si la lectura es válida, una sesión autenticada, no revocada, visible y con actividad dentro de la ventana basta para declarar presencia. Solo cuando ninguna sesión cumple se declara ausencia. La edad se calcula con reloj de servidor y cada ventana excluye su límite superior. La instantánea vacía y completa acredita ausencia durante su vigencia. Las ventanas se proporcionan como parámetros de prueba.

La clasificación solo devuelve online, offline o unknown. No expone identificadores ni genera avisos. Se prueba con fixtures sin sesión real, señal enviada por el navegador, teléfono ni proveedor. La bandeja, el consentimiento, la reevaluación al despachar y la retención quedan pendientes.

## US-013b · Evaluación previa al despacho ficticio

La evaluación pura recibe la referencia de una notificación en espera y una lectura actual de servidor para la misma organización, tienda, titular y pedido. La referencia aporta la versión esperada. La lectura debe ser completa, reciente y corresponder a la versión vigente. Si la actualización venció, fue leída, o falta habilitación de la tienda, consentimiento explícito o verificación del destinatario, la evaluación bloquea. Una lectura futura, desconocida, inválida o caducada también bloquea.

Solo una lectura válida, un evento vigente sin leer y un titular offline en la instantánea multidispositivo producen un resultado elegible simulado. Volver a evaluar con una sesión activa, una lectura nueva, un evento más reciente o consentimiento revocado bloquea el despacho. La evaluación devuelve únicamente un código de decisión y no recibe número ni contenido del mensaje. Las ventanas son parámetros de prueba. La reserva transaccional de la cola, deduplicación, reintentos y conexión a proveedor quedan fuera de este incremento. La elegibilidad por sí sola no es permiso ni garantía de entrega.

## US-013c · Reserva idempotente de un intento ficticio

Un árbitro en memoria reevalúa US-013b en cada intento. Solo un aviso elegible puede reservarse. La primera reserva devuelve `reserved`. Otra reserva elegible de la misma organización, tienda, titular, pedido y versión devuelve `already-reserved`. Una evaluación negativa conserva su motivo aunque exista una reserva anterior y nunca consume una clave. Las versiones y ámbitos autorizados conservan claves independientes.

La reserva es síncrona dentro de una instancia de prueba. Guarda solo la clave compuesta y devuelve un código sin datos de contacto ni contenido. El consumidor debe proporcionar estado actual del servidor. Persistencia, concurrencia multiproceso, caducidad de reservas, reintentos de proveedor y envío se especificarán por separado.

## US-013d · Reserva durable de prueba

El registro de intentos ficticios conserva una sola reserva por referencia al cerrar y reabrir un archivo SQLite dedicado. Bajo el bloqueo de escritura, la evaluación de US-013b usa el reloj confiable del fixture y valida la vigencia de las lecturas antes de consultar la clave. Un aviso que ya no es elegible conserva su motivo y no revela ni crea una reserva. Dos conexiones al mismo archivo comparten la restricción de unicidad.

El archivo registra únicamente la clave compuesta de IDs ficticios. Una reserva no equivale a entrega. Quedan pendientes la retención, el estado de entrega, la recuperación de intentos interrumpidos y el backend autorizado con lecturas de servidor transaccionales.

## US-013e · Arbitraje de reservas entre procesos de prueba

Dos procesos Node independientes abren el mismo fixture SQLite y esperan una señal común para intentar reservar un aviso elegible con la misma referencia. Exactamente uno debe obtener `reserved` y el otro `already-reserved`. Un tercer proceso con una lectura caducada recibe `state-unverified` aunque compita por la misma referencia. Al reabrir el archivo queda una sola clave ficticia. La prueba verifica arbitraje local por archivo. La coordinación distribuida y el despacho siguen pendientes.
