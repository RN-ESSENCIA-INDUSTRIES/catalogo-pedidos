# Feature Specification: Control de desarrollo y regresión visual
**Branch**: tech/spec-kit-control-visual  
**Status**: En implementación | 2026-12-26

## Historias y criterios
- **US1 — Especificaciones trazables (P1):** como responsable, quiero que cada cambio tenga objetivos, criterios, plan, tareas y registro de pruebas, sin alterar el catálogo actual. Dado el HTML de base, cuando se aplique esta integración, su blob permanece idéntico.
- **US2 — Comprobaciones visuales (P1):** como responsable, quiero comprobar catálogo, detalles, guía de tallas, favoritos, menú y carrito en móvil/escritorio y ambos temas, con fotos y datos ficticios. Dado un navegador limpio, al interactuar se capturan evidencias y se comprueban los controles; ninguna solicitud externa llega a producción.
- **US3 — Referencias aprobadas (P2):** comparar automáticamente capturas de nuevas versiones con las referencias revisadas por el responsable. Cuando no haya referencia aprobada el modo de captura no deberá llamarse comparación aprobada. El modo de comparación debe fallar si falta una referencia o se supera el umbral.
- **US4 — Separación (P1):** las comprobaciones no envían solicitudes reales de pedidos, pagos, mensajes ni cambios de estoque.

## Requisitos funcionales
- FR-001: estructura compatible con Spec Kit; bootstrap oficial en entorno de prueba.
- FR-002: prueba repetible de navegación y acciones sin datos reales.
- FR-003: capturas y reporte automático; referencia visual versionada solo tras revisión.
- FR-004: conservar main y HTML sin cambios.

## Fuera de alcance
Cambiar el flujo comercial, iniciar pagos, procesar pedidos reales, integrar Bling, desarrollar R&N Nexus, publicar o fusionar.
