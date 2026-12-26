# Constitución — Proyect. Catálogo

Versión 1.0.0 | 2026-12-26

## I. Especificación antes del código
Cada cambio funcional tendrá una especificación con criterios de aceptación verificables, plan, tareas y resultado de pruebas. Separar hechos verificados de decisiones pendientes. Mantener `docs/INFORME_MAESTRO.md` actualizado.

## II. Producción protegida
La rama main y el sitio publicado no se modifican sin autorización de promoción. Trabajar en ramas independientes. No ejecutar migraciones ni operaciones de escritura en bases reales para hacer pruebas; usar datos ficticios o una instalación de prueba aislada.

## III. Datos, roles e inventario
Conservar identidad de productos/variantes, SKU, precios acordados, stock y reservas. Cambios críticos deben verificarse en servidor, no solo por visibilidad de botones. No activar integraciones externas ni modificar permisos automáticamente. Evitar datos personales, tokens y credenciales en código, documentación, logs o capturas.

## IV. Calidad visual y funcional
Probar móvil y escritorio, tema claro y oscuro, contraste, accesibilidad básica, elementos solapados, navegación y acciones. Las capturas se toman con datos sintéticos y la red de la aplicación bloqueada. Las referencias visuales requieren aprobación humana antes de compararlas. No actualizar referencias para ocultar una regresión.

## V. Entrega trazable
Registrar commit de base, alcance, pruebas realizadas y pendientes, archivos, riesgos y aprobación antes de integrar. Las pruebas de interfaz simuladas no demuestran seguridad del backend ni equivalencia con producción.

## Gobierno
Las reglas se aplican a todas las futuras especificaciones. Cualquier excepción requiere documentación y autorización.
