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
