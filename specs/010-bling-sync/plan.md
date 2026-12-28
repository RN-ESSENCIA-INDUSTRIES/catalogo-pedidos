# Plan — Integración Bling (010)

## Fase 1 — contrato local 
Módulo Node ESM independiente `domain/bling-sync.mjs`: reconciliación de captura normalizada por ámbito, adaptación de lectura inyectada y autenticación de aviso. `links`, `binding` y `previous` son configuración/estado confiables de servidor, nunca del cliente; `complete` sólo puede ser emitido por el futuro colector tras verificar cobertura. Los IDs normalizados son cadenas; la adaptación de IDs y unidades de la API se valida después. No persistencia, HTTP, secretos reales, UI ni cambios del catálogo existente.

## Fase 2 — simulación integrada
B004a incorpora un colector local de páginas numeradas con captura fijada, límite de lectura y validación de cobertura y ámbito. Probar fallo intermedio, discrepancias, duplicados y reintento sin sustituir la vista previa. B004b incorpora una cola aislada por ámbito con deduplicación persistente y estado de obsolescencia. Asegurar serialización o publicación atómica con versión monotónica y evitar que un refresco tardío reemplace un resultado reciente. Integrar en interfaz TEST con datos ficticios; pruebas negativas y responsive claro/oscuro, controles de red y regresiones. Mantener datos anteriores sólo para diagnóstico y mostrar estado obsoleto explícito. No modificar la publicación del catálogo hasta revisar la adaptación de index.html, hash y aislamiento.

## Fase 3 — conector real de lectura (bloqueada)
Diseñar OAuth con state de un solo uso, vínculo verificable de empresa y tienda, tokens en almacén privado, renovación controlada y revocación. Validar contrato API v3, cobertura por depósito y variante, paginación, límites de llamadas por cuenta, retroceso exponencial para 429/errores transitorios y reconciliación. Recibir webhooks con HMAC sobre bytes sin parsear, deduplicación persistente, reintentos y supervisión; comprobar compatibilidad de firma, versión y formato reales. No registrar payloads personales ni tokens. Probar sólo en entorno aislado autorizado, confirmar coste y permisos, realizar revisión antes de autorizar cuenta comercial. Escrituras (ventas, movimientos, producción y reservas) quedan fuera de la fase; definir contratos y aprobaciones explícitas por separado.

## Riesgos
Datos incompletos, SKU duplicado o cambiado, depósitos confundidos, reservas doblemente aplicadas, desorden/reintento de eventos, pérdida de conexión, estado vencido y diferencias de capacidades por cuenta. No convertir un fallo en saldo cero ni declarar sincronización operativa hasta verificar extremo a extremo.
