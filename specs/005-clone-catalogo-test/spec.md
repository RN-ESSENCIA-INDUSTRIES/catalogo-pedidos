# Réplica aislada del catálogo existente — TEST

## Objetivo
El TEST debe ser la aplicación existente, no un catálogo nuevo simplificado. Conservar la composición, estilos y comportamiento de navegación, detalle, favoritos, filtros, guía de tallas y carrito del index.html de desarrollo. Usar exclusivamente modelos, imágenes, precios, stock y estados ficticios.

## Criterios
- El artefacto se genera desde el index.html de la rama autorizada, con hash verificado; se detiene ante cambios no revisados.
- No se publican datos incrustados exportados, credenciales, destinos comerciales ni identificadores reales. Sin conexiones externas, autenticación real ni WhatsApp; el envío queda expresamente simulado. Sin persistencia de clientes.
- Visible “AMBIENTE TESTE”; preservar identidad y controles del catálogo original. Verificar móvil/escritorio claro/oscuro con los siete recorridos existentes, más aislamiento y envío simulado.
- Los flujos de backend/administración que aún no tienen un adaptador de prueba permanecen bloqueados y señalizados; no prometer paridad del servidor.
