# 010 — Integración Bling: sincronización de variantes y saldos

Fecha: 2026-12-28. Estado: primera implementación de dominio aislada; conexión real no habilitada.

## Alcance aprobado
El propietario pidió iniciar Proyecto Bling en Catálogo y R&N Nexus, empezando por actualización automática de variantes y cantidades. Cada instalación conserva su propio ámbito, datos y permisos. La primera fase es de referencia de sólo lectura, sin red, credenciales, aplicación registrada ni operaciones comerciales.

Catálogo: conservar modelos, tallas, colores, fotos, precios, favoritos y carrito; vincular cada variante de la interfaz a un identificador externo y SKU aprobados. La información de disponibilidad se actualizará en TEST mediante fixtures antes de adaptar el catálogo original. Los faltantes, sustituciones aprobadas y cobranza US-009 conservan su propio flujo. No modificar pedidos ni descontar reservas comerciales.

## Criterios de aceptación
1. Una configuración de servidor vincula organización, tienda, conexión, empresa Bling y depósito explícito. No inferir identidad por nombre de modelo/depósito ni usar todas las ubicaciones automáticamente. Vínculos de variante por ID local, ID externo estable y SKU exacto. Un resultado de otro ámbito se rechaza.
2. Preservar cantidades físicas y virtuales separadas. Reflejar discrepancias negativas sin ofrecer cantidad negativa. No asumir que saldo físico es vendible ni descontar dos veces reservas ya cubiertas por la disponibilidad virtual. El saldo externo no es autorización de venta: conciliar reservas locales con las externas antes de prometer disponibilidad.
3. Un adaptador de sólo lectura devuelve una captura normalizada, completa y fechada. No sustituir el último estado válido por errores, páginas incompletas, variantes ausentes o conflictos de ID/SKU. Señalar variantes nuevas sin creación automática; eliminación y cambios de vínculo requieren revisión.
4. Eventos de producto, estoque y estoque virtual disparan una nueva lectura; no aplicar cantidades de un evento como delta. Validar la firma HMAC de los bytes originales y la empresa esperada. Duplicados, retrasos y colisiones no deben hacer retroceder una captura. Otros eventos no realizan operaciones.
5. Interfaz futura: AMBIENTE TESTE, selección por depósito ficticio, conexión simulada, actualización manual/automática, última lectura, error y estado desactualizado; sin ocultar una lectura fallida ni mostrar stock antiguo como confirmado. No bloquear un pedido en curso para refrescar la página.
6. Antes de conexión real: autorización específica del ámbito, credenciales exclusivamente servidor, tokens segregados por conexión, permisos mínimos de lectura, pruebas de aislamiento, cola durable con deduplicación por empresa/conexión/eventId y reconciliación periódica, verificación de coste y reversibilidad. Ninguna escritura en Bling está aprobada por esta fase.

## Referencias oficiales
- https://developer.bling.com.br/perguntas-frequentes — OAuth, state, paginación y límites.
- https://developer.bling.com.br/webhooks — firma de notificaciones, eventos, reintentos y saldos físico/virtual.
- https://developer.bling.com.br/ — documentación API v3; validar formas de respuesta y capacidades por cuenta antes de implementar HTTP.

No se ha consultado la cuenta real, configurado Webhooks ni probado una API externa.

## B004a — Lectura paginada con datos ficticios

Cada página de prueba confirma la organización, tienda, conexión, empresa y depósito. La primera fija ID, fecha y total de la captura. El lector recibe el ID en cada solicitud posterior. Se exige el mismo ámbito en cada fila y se valida el número y la longitud exactos de página, con un tope configurable de 100 páginas de hasta 100 filas. IDs y SKU deben ser únicos dentro de la captura. Las cantidades física y virtual siguen separadas.

Una omisión, discrepancia, lectura fallida o captura de otro ámbito rechaza toda la operación. La reconciliación existente conserva la última vista válida y sigue exigiendo los vínculos aprobados. La paginación es un contrato de prueba local. La atomicidad y el formato de la API externa quedan por verificar.

## B004b — Cola persistente para la simulación local

La cola usa un archivo SQLite dedicado dentro de un directorio de prueba. Recibe el vínculo de variantes y el ámbito completo desde configuración confiable. Primero verifica la firma y la empresa con el contrato existente. Acepta avisos de relectura y deduplica por organización, tienda, conexión, empresa, depósito e ID, incluso al reabrir el archivo. Sólo guarda el identificador y datos normalizados de la operación.

Una concesión temporal serializa el trabajo de cada ámbito. Cuando vence, otro trabajador puede reclamar el aviso. El token de concesión impide que un resultado tardío confirme o cambie el inventario. La vista reconciliada y la confirmación del aviso se guardan en una única transacción. Las lecturas fallidas, incompletas, antiguas o futuras conservan la vista anterior y retrasan el reintento.

El estado informa si la lectura está pendiente, en curso, actualizada, obsoleta o en error, y distingue fecha de captura, último intento y último éxito. La vista anterior es diagnóstica y requiere conciliación de reservas antes de cualquier cálculo de venta. Esta referencia utiliza ejecución explícita del trabajador. El planificador, la cancelación, la retención y los límites de una API quedan pendientes.

## B005 — Consulta de sincronización simulada en TEST

En Ajustes e atualização, el apartado Sincronização permite consultar dos variantes ficticias. La lectura manual y la lectura automática cada 60 segundos con el apartado abierto y la página visible actualizan el estado, la fecha de captura y las cantidades diagnósticas. El reloj interviene únicamente en la demostración. Una referencia de variante ausente impide sustituir la última lectura válida.

La pantalla distingue saldo físico, virtual y disponibilidad del catálogo TEST, calculada desde sus reservas locales. Ninguna lectura altera el inventario, el carrito, sus reservas o el estado de un pedido. El saldo virtual se muestra como diagnóstico hasta resolver B006. El panel identifica los datos como ficticios y la sesión se reinicia al recargar.

La prueba cubre móvil y escritorio en claro y oscuro, aislamiento de red, estado inicial, lectura manual y automática, conservación del dato ante fallo y recuperación, y regresión del aviso de actualización y del pedido. El paquete se genera a partir del mismo HTML revisado.

## B006 — Conciliación de reservas con capturas ficticias

La referencia de dominio recibe el ámbito completo, la vista de stock validada, una lectura completa de reservas locales activas a la hora de evaluación y evidencia de cobertura para la captura externa. Estos datos vienen de un fixture confiable. Se distingue entre ausencia de evidencia y cobertura explícita de cero unidades. La cobertura puede ser parcial y sólo se aplica a la misma reserva, variante y captura. Cada referencia ficticia de cobertura positiva puede atribuirse una vez en todo el ámbito.

Ejemplo verificable. Con saldo virtual 10 y tres unidades reservadas localmente, si dos ya están reflejadas en esa captura se resta sólo una y el resultado diagnóstico es 9. Con cobertura cero confirmada se restan tres y con cobertura completa se conserva 10. Ante demanda pendiente mayor que el saldo se muestran cero unidades y una diferencia explícita. Se conservan el físico y el virtual originales.

Una captura obsoleta, un saldo negativo, una lectura incompleta de reservas o evidencia ausente impiden confirmar un resultado para la variante afectada. Una cobertura excesiva, evidencia duplicada o fuera de captura, variante no vinculada o ámbito ajeno se rechaza. La conciliación es de sólo lectura y devuelve cantidades diagnósticas. El cálculo de venta, las transiciones de reserva, la autoridad de cada fuente y el mecanismo real de evidencia requieren validación aparte.
