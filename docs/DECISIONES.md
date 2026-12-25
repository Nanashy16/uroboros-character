# Decisiones aprobadas de la Fase 03

El propietario aprobó las siguientes decisiones para UROBOROS Character Manager.

| ID | Decisión |
| --- | --- |
| D-10 | IndexedDB como motor de persistencia local. |
| D-11 | Guardado automático, control de revisiones, errores visibles y backups JSON versionados. |
| D-12 | GitHub Actions como sistema de integración continua. |
| D-13 | Creación e introducción manual de personajes inicialmente. |
| D-14 | Papelera temporal con posibilidad de restauración. |
| D-15 | Importación de personajes duplicados como copia independiente con nuevo identificador. |

## Restricción económica transversal

Durante el desarrollo del MVP, el coste adicional de infraestructura debe mantenerse en **0 €/mes**. Cualquier servicio o cambio que pueda generar costes adicionales requiere autorización expresa del propietario antes de contratarlo o activarlo.

## F03-T02 · Decisiones aprobadas por el propietario

- DT-02.1. IndexedDB nativo con dos almacenes y sin dependencias de producción adicionales.
- DT-02.2. Pruebas automatizadas en navegador real. Cualquier dependencia adicional requiere autorización específica.
- DT-02.3. Transacciones atómicas, validación estricta, copias aisladas y errores del contrato vigente.

## F03-T02 · Correcciones aprobadas tras la auditoría

- DT-02.4. Un ID eliminado definitivamente queda retirado durante la vida del repositorio. La restauración desde la papelera conserva la identidad hasta ese borrado.
- DT-02.5. La retirada guarda únicamente la clave compuesta `['retiredCharacterId', id]` y el booleano `true` en settings. La eliminación y la reserva se confirman juntas.
- DT-02.6. IndexedDB V2 conserva ambos almacenes y CharacterRecordV1. Los clientes que solicitan V1 no pueden reabrir V2.
- DT-02.7. Crear con un ID reservado produce DUPLICATE_ID. Las modificaciones de un personaje ausente producen NOT_FOUND. Se mantienen las firmas y variantes de error de F03-T01.
- DT-02.8. Se requiere verificar la persistencia tras reiniciar Chrome con el mismo perfil y origen, y la concurrencia entre pestañas independientes.
- DT-02.9. Se conservan los registros corruptos. El listado se rechaza con INVALID_DATA e identifica la clave afectada.
- DT-02.10. Una apertura abandonada no puede iniciar escrituras tardías. Las operaciones solo confirman éxito al completar la transacción.

La fusión permanece pendiente de una nueva auditoría independiente y autorización expresa.
