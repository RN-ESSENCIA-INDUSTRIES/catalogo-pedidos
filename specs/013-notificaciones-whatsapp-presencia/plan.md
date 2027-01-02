# Plan preliminar · US-013
1. Terminar el flujo definitivo de pedidos y autenticar titularidad por organización/tienda.
2. Diseñar presencia autenticada por sesión, señal de actividad/visibilidad, expiración, agregación multidispositivo; evaluar tasa de señales, escalabilidad y privacidad. Definir cuándo despachar avisos no leídos tras desconexión.
3. Implementar bandeja de notificaciones persistente ligada a eventos de pedido y cola de salida transaccional/idempotente. Reevaluar presencia y estado en el envío.
4. Simular entrega, fallos/reintentos, reconexión, lecturas, consentimiento y deduplicación con fixtures; comprobar responsive, aislamiento de tiendas y privacidad.
5. Revisar requisitos actuales de integración oficial de WhatsApp, plantillas, permisos, costos y configuración por tienda; habilitar únicamente tras autorización de lanzamiento. Mantener modo manual existente.

6. US-013a implementa primero la clasificación pura. Validar alcance exacto de la instantánea y cada sesión, reloj, integridad, duplicados, visibilidad, autenticación y vigencia. Verificar límites y múltiples dispositivos mediante pruebas Node. Mantener el módulo fuera del paquete estático.

7. US-013b reutiliza la clasificación 013a y añade un verificador puro de alcance, versión vigente, vigencia, lectura, habilitación y consentimiento. Probar la evaluación repetida antes de un despacho ficticio. Aislar del build de Pages. La futura cola deberá arbitrar concurrencia y reevaluar con fuentes autenticadas antes de toda acción de proveedor.

8. US-013c prueba deduplicación de un intento ficticio en una instancia en memoria. Reutilizar la evaluación justo antes de reservar y excluir el módulo de Pages. Validar que reconexión, lectura, revocación o estado incompleto no consuman ni revelen una reserva.

9. US-013d añade un fixture SQLite dedicado para conservar la deduplicación al reabrir el archivo. Usar un identificador de aplicación y versión, una escritura atómica por clave y un reloj inyectado. Probar reapertura, conexiones independientes, fallo de inserción y reevaluación antes de deduplicar. Excluirlo de Pages.

10. US-013e verifica el árbitro SQLite existente con procesos separados, una barrera antes de reservar y una referencia de prueba compartida. Incluir un participante con evidencia caducada. Comprobar resultados y número de filas al reabrir. Verificar la regresión y la equivalencia del paquete Pages.
