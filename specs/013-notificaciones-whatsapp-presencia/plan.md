# Plan preliminar · US-013
1. Terminar el flujo definitivo de pedidos y autenticar titularidad por organización/tienda.
2. Diseñar presencia autenticada por sesión, señal de actividad/visibilidad, expiración, agregación multidispositivo; evaluar tasa de señales, escalabilidad y privacidad. Definir cuándo despachar avisos no leídos tras desconexión.
3. Implementar bandeja de notificaciones persistente ligada a eventos de pedido y cola de salida transaccional/idempotente. Reevaluar presencia y estado en el envío.
4. Simular entrega, fallos/reintentos, reconexión, lecturas, consentimiento y deduplicación con fixtures; comprobar responsive, aislamiento de tiendas y privacidad.
5. Revisar requisitos actuales de integración oficial de WhatsApp, plantillas, permisos, costos y configuración por tienda; habilitar únicamente tras autorización de lanzamiento. Mantener modo manual existente.

6. US-013a implementa primero la clasificación pura. Validar alcance exacto de la instantánea y cada sesión, reloj, integridad, duplicados, visibilidad, autenticación y vigencia. Verificar límites y múltiples dispositivos mediante pruebas Node. Mantener el módulo fuera del paquete estático.
