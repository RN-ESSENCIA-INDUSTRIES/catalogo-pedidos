# Plan — Integración Bling (010)

## Fase 1 — contrato local 
Módulo Node ESM independiente `domain/bling-sync.mjs`: reconciliación de captura normalizada por ámbito, adaptación de lectura inyectada y autenticación de aviso. `links`, `binding` y `previous` son configuración/estado confiables de servidor, nunca del cliente; `complete` sólo puede ser emitido por el futuro colector tras verificar cobertura. Los IDs normalizados son cadenas; la adaptación de IDs y unidades de la API se valida después. No persistencia, HTTP, secretos reales, UI ni cambios del catálogo existente.

## Fase 2 — simulación integrada
B004a incorpora un colector local de páginas numeradas con captura fijada, límite de lectura y validación de cobertura y ámbito. Probar fallo intermedio, discrepancias, duplicados y reintento sin sustituir la vista previa. B004b usa SQLite local de Node para deduplicación persistente, reintento y estado de obsolescencia. Reclamar con concesión temporal y token por ámbito, reconciliar fuera de la transacción, y confirmar la vista y el aviso juntos. Probar reapertura, concurrencia, caducidad, aislamiento y recuperación tras fallo. B005 integra la simulación en TEST tras revisión de la réplica. Integrar en interfaz TEST con datos ficticios; pruebas negativas y responsive claro/oscuro, controles de red y regresiones. Mantener datos anteriores sólo para diagnóstico y mostrar estado obsoleto explícito. No modificar la publicación del catálogo hasta revisar la adaptación de index.html, hash y aislamiento.

## Fase 3 — conector real de lectura (bloqueada)
Diseñar OAuth con state de un solo uso, vínculo verificable de empresa y tienda, tokens en almacén privado, renovación controlada y revocación. Validar contrato API v3, cobertura por depósito y variante, paginación, límites de llamadas por cuenta, retroceso exponencial para 429/errores transitorios y reconciliación. Recibir webhooks con HMAC sobre bytes sin parsear, deduplicación persistente, reintentos y supervisión; comprobar compatibilidad de firma, versión y formato reales. No registrar payloads personales ni tokens. Probar sólo en entorno aislado autorizado, confirmar coste y permisos, realizar revisión antes de autorizar cuenta comercial. Escrituras (ventas, movimientos, producción y reservas) quedan fuera de la fase; definir contratos y aprobaciones explícitas por separado.

## Riesgos
Datos incompletos, SKU duplicado o cambiado, depósitos confundidos, reservas doblemente aplicadas, desorden/reintento de eventos, pérdida de conexión, estado vencido y diferencias de capacidades por cuenta. No convertir un fallo en saldo cero ni declarar sincronización operativa hasta verificar extremo a extremo.

## B005 — Preparación de la pantalla TEST

Añadir la consulta al panel administrativo de la réplica generada. Leer dos registros ficticios asociados a ID de variante estable. Reusar el cálculo de disponibilidad del catálogo sin aplicar saldos externos. Conservar una lectura válida si falla la siguiente y suspender el refresco automático fuera del apartado. Ejecutar el build, el verificador y la suite aislada Chromium antes de promover a Cloudflare TEST.

## B006 — Conciliación de dominio con fixtures

Añadir a `domain/bling-sync.mjs` una consulta pura sobre la vista existente. Validar ámbito de la captura y de las lecturas de reservas y cobertura. Exigir la misma marca temporal de captura que identifica a la vista en este contrato. Indexar reservas locales activas y cobertura por ID, comprobar variante, cantidad y unicidad de la evidencia. Sumar por variante sólo la parte pendiente confirmada. Señalar resultados indeterminados y diferencias con pruebas de regresión Node. Ejecutar de nuevo las guardas del paquete TEST y usar CI para la regresión visual. El cálculo queda fuera de las rutas publicables y no cambia la réplica, el checkout ni el aviso de actualización.
