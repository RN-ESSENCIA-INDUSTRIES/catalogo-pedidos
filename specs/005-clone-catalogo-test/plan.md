# Plan
1. Generar una copia derivada determinísticamente del index.html revisado; reemplazar solo datos, destinos, credenciales, efectos externos y almacenamiento. Conservar CSS y lógica de interfaz.
2. Usar fixture autocontenido y adaptador fail-closed; CSP sin red, medios únicamente locales/data, formularios sin envío. Proteger la rama y salida de Cloudflare existentes.
3. Validar el paquete, repetir los recorridos visuales del catálogo fuente con fixture equivalente y pruebas negativas en navegador. Registrar la limitación de autenticación y backend simulados. Publicar solo si pasan.
