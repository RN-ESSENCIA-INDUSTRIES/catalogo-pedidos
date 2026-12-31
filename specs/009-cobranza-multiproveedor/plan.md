# Plan US-009

1. Especificar estados y contratos de preparación, sustitución por pieza, aprobación por cliente y versión definitiva del pedido. Separar reserva de inventario y confirmación del pago.
2. Crear contrato de adaptadores de cobranza (Pix, crédito, débito, boleto) en entorno aislado: capacidades, generación de cobranza identificada, consulta de estado, cancelación cuando sea soportada, notificación y consulta de devolución. Preferir primero un adaptador totalmente simulado con pruebas negativas. La aplicación controla el pedido; el banco confirma la transacción.
3. Diseñar configuración por tienda en interfaz administrativa con política de recargos por método/cuotas, cotización versionada, simuladores y modo manual de generación de links y boleto, sin pedir credenciales reales. Probar separación por tienda y privacidad de los comprobantes.
4. Antes de un conector real, verificar documentación vigente, contratación, elegibilidad CPF/CNPJ, tarifas, entorno de prueba separado, gestión de credenciales, autenticación de notificaciones y conciliación. Requerir autorización específica para recursos, credenciales y operaciones comerciales.
5. Integrar en producción sólo después de revisar y aprobar las pruebas y el flujo correspondiente. La disponibilidad automática depende de los bancos y cuentas validados.

6. Probar primero la propuesta de monto y cuotas sin cobro: importes en centavos, 5% total para dos cuotas como ejemplo, transparencia al cliente, precio congelado, separación de las tasas del proveedor y recargo de tienda y conciliación de pagos reales sólo en etapa autorizada.

7. US-009a implementa `domain/payment-quote.mjs` como módulo puro de cotización y verificación de vigencia frente al pedido. Usar aritmética entera, configuraciones explícitas por tienda, fixtures y pruebas de rechazo. Comprobar regresión del paquete TEST y mantener el cálculo de dominio fuera de la carpeta publicable.

8. US-009b implementa un cálculo aislado de la revisión del pedido a partir de líneas preparadas y alternativas confiables de la misma tienda. Aprobar únicamente la versión y el contenido que vio el cliente autenticado. Entregar una versión ficticia apta para cotización y probar faltantes pendientes, cambios de versión o precio, acceso cruzado, retiro completo y compatibilidad con US-009a. Mantener el paquete estático y sus pruebas vigentes.

9. US-009c implementa un registro aislado de intentos pendientes en memoria. Reutilizar la validación de US-009a, titularidad versionada del pedido y términos identificados por huella. Probar reintentos, claves en conflicto, nueva versión con tentativa pendiente y aislamiento. Verificar regresión del paquete TEST.

10. US-009d conserva la función de creación y añade una operación explícita de cancelación en el mismo registro ficticio. Validar titularidad vigente, ámbito, versión e intento. Preservar la clave de creación y la huella consumida. Probar que una cancelación repetida o ajena no afecta otros intentos y que un intento nuevo requiere otra cotización aprobada. Ejecutar regresión de dominio y del paquete TEST.
