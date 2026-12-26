# Informe maestro — Proyect. Catálogo

## 2026-12-26 — Integración inicial Spec Kit y control visual
- Base main: 216ca79d35488f98918718a9abfb27792cf0c67c (V12.13.1).
- Rama de trabajo: tech/spec-kit-control-visual.
- Alcance: documentación, herramientas de desarrollo y CI aislado, sin modificar index.html ni servicios reales.
- Spec Kit: templates oficiales v1.5.1 con licencia; constitución; especificaciones; skill de proyecto; script de inicialización oficial en carpeta vacía. Inicialización oficial v1.5.1 confirmada mediante job spec-kit del workflow 51999431084; artefacto SHA-256 verificado e integración generada incorporada a la rama.
- Control visual: pruebas con datos ficticios; Chromium local no disponible en el ambiente inicial. Primera ejecución remota (51999431084): 8/28 capturas, selector del test corregido. Segunda (51999754098): 20/28 capturas, las cuatro combinaciones fallan. Escritorio: la guía queda tapada por la galería/barra de acciones (clic no accesible). Móvil: retorno del carrito no accionable (encabezado de pedido no visible). Revisadas capturas sintéticas y verificado digest del artefacto. Se registra el fallo sin falsear resultado; recuperación diagnóstica permite continuar con las demás pantallas. Comparador local comprobó referencias ausentes, iguales y diferentes. Referencias definitivas pendientes de revisión y aprobación.
- Advertencia: el repositorio es público. No incluir datos personales, credenciales, inventario real, ni capturas de sesiones reales.
- Antes de producción: inspeccionar resultados, aprobar referencias y autorizar promoción. No ejecutar SQL, no activar Bling ni cambiar permisos.
- Próximo alcance comercial (no implementado): central de pedidos, permisos y resolución de faltantes por unidad. Debe tener su propia especificación y validación de reglas.
