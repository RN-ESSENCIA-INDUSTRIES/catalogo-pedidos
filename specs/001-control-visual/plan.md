# Plan técnico: Control visual
Base: commit 216ca79d35488f98918718a9abfb27792cf0c67c; blob index.html 586e96ff8f6d945114c6563c8a9197ab9b11a3fc.

- Stack existente HTML/CSS/JS; conservarlo sin modificaciones.
- Spec Kit oficial v1.5.1 fijado. Templates upstream con licencia MIT; bootstrap CLI Codex en copia temporal. Constitución local y una skill de proyecto independiente.
- Python 3.12 + Playwright 1.62.0 + Pillow 12.1.1; Chromium gestionado por Playwright. Ejecutar con contexto limpio, ruta virtual local y respuestas sintéticas; abortar tráfico externo.
- Escenarios en 390×844 y 1280×900, tema claro/oscuro. Comprobar posiciones y estados; guardar pantallas de inicio, favoritos, detalle/color, guía, carrito, menú. Comparación pixel a pixel solo en entornos equivalentes y con referencia explícita.
- CI en GitHub Actions sin credenciales de producción, sin permisos de escritura, artefactos de duración limitada.
- Referencias se aprueban después de inspección humana, no se generan automáticamente como definitivas.
