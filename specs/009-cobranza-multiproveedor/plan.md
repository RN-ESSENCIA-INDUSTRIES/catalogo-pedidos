# Plan US-009

1. Especificar estados y contratos de preparación, sustitución por pieza, aprobación por cliente y versión definitiva del pedido. Separar reserva de inventario y confirmación del pago.
2. Crear contrato de adaptadores Pix en entorno aislado: capacidades, generación de cobranza identificada, consulta de estado, cancelación cuando sea soportada, notificación y consulta de devolución. Preferir primero un adaptador totalmente simulado con pruebas negativas. La aplicación controla el pedido; el banco confirma la transacción.
3. Diseñar configuración por tienda en interfaz administrativa con simuladores y modo manual, sin pedir credenciales reales. Probar separación por tienda y privacidad de los comprobantes.
4. Antes de un conector real, verificar documentación vigente, contratación, elegibilidad CPF/CNPJ, tarifas, entorno de prueba separado, gestión de credenciales, autenticación de notificaciones y conciliación. Requerir autorización específica para recursos, credenciales y operaciones comerciales.
5. Integrar en producción sólo después de revisar y aprobar las pruebas y el flujo correspondiente. La disponibilidad automática depende de los bancos y cuentas validados.
