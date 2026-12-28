# 004 — Catálogo TEST para Cloudflare Pages

## Escenarios de aceptación

- CA-01. El visitante ve AMBIENTE TESTE, busca modelos ficticios y abre su detalle en claro y oscuro. La guía está junto a las opciones y responde en móvil y escritorio.
- CA-02. Se elige una variante disponible, se añade al carrito, se ajusta la cantidad hasta el stock simulado y se vuelve al catálogo. Una variante agotada no se agrega. Al recargar se descarta la sesión ficticia.
- CA-03. El recorrido no inicia llamadas fuera del origen de prueba. El navegador bloquea conexiones y envíos de formularios por política de contenido. Solo se sirven los archivos estáticos de la carpeta deliberadamente seleccionada.
- CA-04. Una rama distinta, un archivo inesperado o una referencia externa hacen que la validación de publicación falle.

## Requisitos

- Publicar eventualmente solo `pages-test/` desde `test/cloudflare-pages` en el proyecto independiente `elody-catalogo-test`.
- Usar catálogo y cantidades inventados. El carrito solo existe en memoria. El demo no requiere ingreso de datos de clientes ni envío de pedidos.
- Preservar los comportamientos corregidos en 002 para guía de tallas y retorno del carrito en claro y oscuro. La demostración se construye con archivos propios y no reutiliza el HTML comercial ni su lógica de integración.
- Verificar rama, archivos y aislamiento antes de servir el primer despliegue. La autorización de publicación queda fuera de esta implementación.
