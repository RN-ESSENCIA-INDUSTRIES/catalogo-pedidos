# Correcciones de interfaz y privacidad del documento inicial
**Estado:** En pruebas | 2026-12-26

## Criterios
1. En escritorio y móvil la guía de tallas está en la columna de selección del producto (junto a colores y tallas), sin quedar tapada por la galería ni las acciones. Puede abrirse y cerrarse por clic real.
2. El carrito se superpone al encabezado del catálogo; su botón Voltar es accesible en ambos temas y tamaños, incluso después de modificar cantidades. La barra superior del pedido conserva contraste en oscuro.
3. El HTML inicial no incluye la foto, documento, identidad, correo ni beneficios personalizados de la sesión que se usó para exportarlo. El estado de invitado se renderiza hasta que se valide la sesión real.
4. No cambiar reglas comerciales, conexión, datos de productos, stock, reservas, SKU, autenticación ni operaciones de servidor. La corrección no elimina información de commits históricos ni modifica la rama de producción.

## Validación
Ejecutar las 28 capturas y los cuatro escenarios Playwright aislados. Un clic bloqueado sigue siendo fallo. Revisar evidencia antes de aprobar referencias.
