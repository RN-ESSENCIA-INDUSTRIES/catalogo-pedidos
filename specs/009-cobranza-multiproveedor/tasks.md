# Tareas US-009

- [x] Registrar preferencia de cobertura brasileña y banco elegible por tienda.
- [ ] Definir contrato de cobranza ficticia versionada y confirmación idempotente.
- [ ] Especificar preparación/faltantes y aprobación del cliente antes de generar cobro.
- [ ] Implementar adaptadores sintéticos y probar aislamiento, discrepancias y reintentos.
- [ ] Diseñar configuración TEST, estados y comprobante del cliente.
- [ ] Elaborar matriz de elegibilidad por banco, tipo de cuenta y modalidad de pago a partir de documentación oficial. No habilitar una institución hasta validarla.
- [ ] Conectores reales exclusivamente con autorización comercial específica y pruebas en entorno aislado.

- [x] Registrar requisitos de links de crédito/débito, boleto y recargo por cuotas por tienda, incluido ejemplo R$ 200 + 5% = R$ 210 en 2 cuotas de R$ 105.
- [x] US-009a: motor de cotización ficticia en centavos por tienda, desglose congelado, compatibilidad de modalidad/cuotas y comparación con versión definitiva del pedido.
- [ ] Diseñar instrucciones del link manual vinculado a cotización y validación/conciliación de pagos temporales y boleto.
- [x] US-009b: validar faltantes por línea, generar propuesta ficticia con total y exigir consentimiento exacto del cliente antes de obtener una versión definitiva para US-009a.
- [x] US-009c: aprobación de cotización y registro ficticio idempotente de intento pendiente, con bloqueo de cobros duplicados.
- [x] US-009d: cancelar un intento ficticio con consentimiento explícito, preservar términos e idempotencia y exigir otra cotización para reintentar tras cancelación.
