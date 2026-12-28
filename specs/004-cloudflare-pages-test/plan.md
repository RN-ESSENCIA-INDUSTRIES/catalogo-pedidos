# Plan 004

- Crear un prototipo estático en portugués con catálogo sintético, selección de variantes, guía y carrito de prueba.
- Incluir política de contenido en la respuesta y en el documento, con recursos locales y conexiones de aplicación bloqueadas. Mantener los archivos de pruebas y configuración fuera de la carpeta publicable.
- Validar el paquete y ejecutar recorridos con datos ficticios en Chromium para móvil y escritorio, ambos temas. Comprobar rama alternativa, intento de conexión sintético y archivo extra.
- Configurar Cloudflare Pages solo después de la autorización. La salida del build será `pages-test`; el build comprobará `CF_PAGES_BRANCH`.
