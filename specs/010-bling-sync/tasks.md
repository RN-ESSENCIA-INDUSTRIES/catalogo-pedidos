# Tareas — Integración Bling (010)

- [x] B001 Especificar alcance seguro por organización/tienda/conexión/empresa/depósito.
- [x] B002 Implementar reconciliación de ID/SKU y saldos físico/virtual, lectura inyectable y verificación de avisos firmados.
- [x] B003 Añadir pruebas de capturas completas, aislamiento, duplicados, datos faltantes, saldos negativos, obsolescencia, error de lectura y firmas.
- [x] B004a Colector paginado sintético con pruebas de cobertura, aislamiento y recuperación.
- [x] B004b Cola idempotente durable de referencia y estado de conexión/obsolescencia.
- [x] B005 Interfaz TEST con lectura manual/automática ficticia, estado, última captura y disponibilidad local. CI 52613971522 y paquete publicado comprobados.
- [x] B006 Conciliar reservas activas y cobertura de la misma captura con fixtures. Probar cobertura total, parcial, cero y desconocida, ámbito, duplicados, obsolescencia y faltantes. Conservar autorización de venta fuera del contrato.
- [ ] B007 Diseñar conector OAuth/API y pruebas de contrato aisladas tras verificar condiciones, coste y autorización del entorno.
- [ ] B008 Autorizar separadamente cuenta, depósito y alcance reales. No habilitar escrituras como parte del conector de lectura.
