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

F03-T02 cerrada y fusionada mediante PR #7 en 2446978f18cf3708c2d99aaa2e09da30fe7b0568.

## F03-T03 · Autorización del propietario (25-12-2026)

1. DT-03.1. Copia independiente de Wololo con UUID nuevo solo en primera instalación acreditada tras aceptar expresamente. Cerrar sin aceptar conserva pending. No regenerar eliminados.
2. DT-03.2. Guardado tras 500 ms de pausa, objetivo de 2 s durante edición continua y cola serializada. Omitir contenido equivalente al confirmado y conservar ediciones durante la escritura.
3. DT-03.3. Indicadores de carga, pendiente, guardando, guardado, error y conflicto.
4. DT-03.4. Bloquear sesiones obsoletas sin sobrescribir. Mantener la vista local o recargar la misma ficha con confirmación de descarte si hay cambios.
5. DT-03.5. Gestor independiente de React, inicio idempotente y respuestas invalidadas al desmontar.
6. DT-03.6. Revalidar pending, ausencia de registros y claves adicionales en settings y creación, selección y confirmación atómicas en IndexedDB V2.
7. DT-03.7. Aislar sesión, identidad y revisión en cada escritura. Identidad propia por instancia y operación, incluso A-B-A.
8. DT-03.8. Intentar guardar en segundo plano, sin garantizar persistencia ante terminación forzada. Revalidar al volver a visible o pageshow tras las escrituras propias. Incorporar revisiones externas únicamente con sesión limpia.

F03-T03 fusionada y cerrada mediante PR #8, commit c6e6156baf82a51dcc8b0c1ee6c1dad90e570d7b.

## F03-T04 · Decisiones aprobadas por el propietario el 26/12/2026

### DT-04.1 — Acceso al selector

Convertir el nombre del personaje situado en la
cabecera en un elemento interactivo accesible.

Al pulsarlo se abrirá el selector de personajes.

Conservar la identidad visual de la aplicación.

No añadir una quinta pantalla permanente al menú
principal.

No obligar a seleccionar personaje cada vez que
se abre la aplicación cuando existe una selección
válida.

El selector debe poder cerrarse sin modificar la
selección cuando existe una sesión activa.

### DT-04.2 — Presentación de personajes

Utilizar tarjetas compactas y adaptables.

Mostrar:

- Nombre.
- Raza.
- Nivel, cuando exista en el modelo.
- Última modificación.
- Indicador de personaje activo.
- Acción de selección.

Utilizar exclusivamente información existente en
el modelo y los metadatos de persistencia.

Permitir que existan personajes con nombres iguales.
Utilizar siempre su identificador real para determinar
la identidad y selección.

No modificar Character para añadir campos visuales.

No incorporar retratos, creación, duplicación,
eliminación, importación o edición de personajes.

### DT-04.3 — Orden del listado

Mostrar primero el personaje activo.

Ordenar los restantes por updatedAt descendente.

Comparar instantes temporales correctamente.

Resolver empates mediante el nombre y finalmente
mediante el identificador de personaje.

Garantizar un resultado determinista.

No modificar el orden ni contenido de los registros
almacenados por el mero hecho de ordenarlos para
su presentación.

### DT-04.4 — Transición segura entre personajes

Antes de cambiar de personaje:

1. Impedir transiciones simultáneas incompatibles.

2. Pausar temporalmente las modificaciones del
   personaje durante la transición.

3. Resolver todas las escrituras pendientes.

4. Esperar las escrituras en curso y cualquier
   modificación posterior todavía pendiente.

5. Confirmar que no existen cambios locales sin
   resolver.

6. Validar el personaje de destino.

7. Confirmar de manera segura la nueva selección.

8. Inicializar la nueva sesión utilizando el
   personaje y la revisión correctos.

9. Sustituir la sesión anterior únicamente cuando
   la transición pueda completarse de forma segura.

10. Evitar que operaciones antiguas puedan modificar
    la nueva sesión.

11. Restablecer la edición al finalizar correctamente.

No incrementar la revisión de ningún personaje
por seleccionarlo o consultar sus datos.

No perder modificaciones durante el cambio.

### DT-04.5 — Política de errores

Si el guardado previo falla:

- Cancelar la transición.
- Conservar la ficha actual.
- Conservar los cambios locales.
- Mantener la selección anterior siempre que siga
  siendo válida.
- Mostrar el error correspondiente.
- Permitir únicamente reintentos seguros.

Si el destino desaparece, está en papelera, resulta
inválido o deja de estar disponible:

- No seleccionarlo.
- No sustituir el contenido actual.
- Informar al usuario.
- Actualizar el listado cuando proceda.

Si el usuario selecciona el personaje ya activo:

- Cerrar el selector.
- No realizar escrituras innecesarias.
- No reinicializar la sesión.

No descartar cambios automáticamente.

No sobrescribir revisiones externas.

### DT-04.6 — Selección compartida entre pestañas

Mantener la selección compartida mediante settings
de IndexedDB V2.

No introducir selección independiente por pestaña.

Conservar las protecciones existentes frente a
modificaciones concurrentes.

Si otra pestaña modifica la selección:

- Nunca redirigir una escritura al nuevo personaje.
- Identificar la pérdida de vigencia de la sesión.
- Conservar modificaciones pendientes.
- Informar del conflicto cuando corresponda.
- Permitir una recuperación segura y explícita.

Una sesión limpia podrá recuperar la selección
actual mediante un flujo seguro de revalidación.

Una sesión con modificaciones pendientes no podrá
perderlas por adoptar una selección externa.

Coordinar la transición con visibilitychange,
pageshow, pagehide y los mecanismos existentes
de reanudación.

No introducir bloqueos exclusivos de navegador
que impidan utilizar varias pestañas.

### DT-04.7 — Ausencia de selección

Aplicar la siguiente matriz:

- Instalación nueva acreditada:
  mantener la bienvenida y aceptación expresa
  de la copia de Wololo implementada en F03-T03.

- Selección válida:
  recuperar directamente el personaje.

- Personajes disponibles sin selección:
  mostrar el selector.

- Ningún personaje disponible:
  mostrar un estado vacío comprensible.

- Únicamente personajes en papelera:
  conservarlos sin restauración automática.

- Todos los personajes eliminados:
  conservar el repositorio vacío.

- Selección inválida con otras fichas disponibles:
  permitir recuperación segura mediante selección
  explícita de una ficha válida.

- Datos corruptos:
  informar del problema y conservar los datos.

Respetar que CharacterRepository.list rechaza
el listado completo cuando detecta registros
estructuralmente corruptos.

No ocultar silenciosamente registros dañados.

No regenerar Wololo en repositorios preexistentes.

No eliminar ni reconstruir automáticamente
el almacenamiento.

## F03-T05 · Decisiones aprobadas por el propietario en la planificación

La aprobación cubre el diseño general. La entrega A implementa únicamente el modelo, la fábrica y su validación.

- DT-05.1 (C). Crear desde primera ejecución, selector y estado sin selección. Wololo sigue como demostración opcional.
- DT-05.2 (A y C). Personaje nuevo y transcripción comparten modelo. El formulario futuro tendrá siete pasos en orden. Identidad, atributos y habilidades, experiencia y dinero, equipo e inventario, capacidades, recursos y combate, revisión final.
- DT-05.3 (A y B). ID opaco único por intento, nombres repetibles. B comprobará ocupación y retirada para impedir reutilización.
- DT-05.4 (A). Fábrica sin fixtures ni valores particulares de Wololo.
- DT-05.5 (A). Datos manuales salvo máximos de PV y PM, iniciativa y esquiva, delegados al motor.
- DT-05.6 (A). Separar estructura, función, advertencias normativas y de compatibilidad. Distinguir reglas verificadas de excepciones autorizadas.
- DT-05.7 (C). Borrador temporal en memoria y sessionStorage, recuperación controlada y degradación segura ante fallos.
- DT-05.8 (B y C). Confirmación expresa, cancelación protegida y prevención de duplicados.
- DT-05.9 (B). Crear y seleccionar en una transacción de IndexedDB V2.
- DT-05.10 (B). Conservar drain, revisiones, conflictos, generaciones y descarte de respuestas antiguas de T03 y T04.
- DT-05.11 (C). Interfaz accesible y coherente con la estética actual en ordenador, tablet y smartphone.
- DT-05.12 (A y C). Representar y validar capacidades manuales sin automatizar efectos. C adaptará la pantalla de capacidades.
- DT-05.13 (A). Mantener equipo e inventario independientes con sus estructuras actuales.
- DT-05.14. A cubre el modelo, B la persistencia y sesión, C la experiencia de creación. Cada entrega requiere auditoría independiente y autorización expresa de fusión.
- DT-05.15. Reutilizar lógica y futuros componentes. Edición integral aplazada.
- DT-05.16 (A y futuro). Admitir elementos ausentes de los catálogos y conservar instancias independientes, incluidas personalizaciones y creaciones del máster. Una futura referencia opcional a una definición deberá permitir actualizar catálogos sin sobrescribir instancias ni reconstruir personajes. Vinculación, migración y actualización automática aplazadas.

## F03-T05.C · Decisiones visuales aprobadas por el propietario en la planificación

El acuerdo cubre C1, C2 y C3. C1 solo habilita la previsualización local. Los accesos y la confirmación definitivos siguen pendientes.

- DV-01 (C1). Asistente a pantalla completa separado de la ficha activa.
- DV-02 (C1). Conservar la estética oscura y dorada.
- DV-03 (C1). Navegación lateral en ordenador y compacta en tablet y móvil.
- DV-04 (C1–C3). Aplazamiento explícito con «Completar después». La creación definitiva exigirá todos los campos obligatorios.
- DV-05 (C1 y C2). Preparar tarjetas desplegables. Habilidades, equipo, inventario y capacidades se desarrollarán en C2.
- DV-06 (C2). Diferenciar valores manuales, calculados, opcionales, personalizados y de catálogo.
- DV-07 (C2). Modificadores avanzados contraídos inicialmente.
- DV-08 (C2). Confirmación rápida de ceros y máximos sin sobrescribir datos silenciosamente.
- DV-09 (C2). Representar por separado salmos completos y milagros individuales.
- DV-10 (C1 y C2). Acceso directo desde revisión a los seis apartados previos. La revisión de datos completos corresponde a C2.
- DV-11 (C1). Conservar y salir solo tras verificar que se puede recuperar la última versión.
- DV-12 (C3). Abrir Partida después de una creación confirmada.
- DV-13. Entregas independientes C1, C2 y C3 con auditoría y autorización expresa antes de cada fusión.

## F03-T05.C2 · Autorización del propietario

Aprobados los tres bloques internos, los siete apartados, la validación y los criterios de aceptación sobre 231 pruebas. Se mantienen DT-05.1 a DT-05.16 y DV-01 a DV-13. Autorización limitada a implementar C2 en una rama propia. C3, la fusión y el cierre siguen pendientes. Véase [F03-T05-C2](F03-T05-C2.md).

## F03-T05.C3 · Integración autorizada

Sobre dac6b8afbb81b64d7a0501e6ec15b6acb0968c3f se aprueban los tres bloques y 60 criterios del [plan](F03-T05-C3-planificacion.md). Siguen vigentes DT-05.1 a DT-05.16 y DV-01 a DV-13. El cierre previo de C2 incluye la aprobación visual y la fusión de la PR #13.

- DC3-01 A. Borrador temporal por pestaña, sin migración a IndexedDB.
- DC3-02 A. Volver al origen compatible al cancelar.
- DC3-03 A. Confirmación expresa mediante diálogo.
- DC3-04 A. Corregir OBS-C2-04 incluso sin cantidad total.
- DC3-05 A. Borrador en memoria con advertencia y confirmación específica. La creación definitiva requiere almacenamiento local funcional.

Sin autorización de fusión, cierre de T05 ni inicio de T06. Véase el [informe de integración](F03-T05-C3.md).

## F03-T06 · decisiones del propietario del 28/12/2026

[Plan aprobado](https://chatgpt.com/space/page_a5e22663bc0881918c0aaab553fe658f). Opción A en las 19 decisiones. Solo se autoriza implementar [la entrega A](F03-T06-A.md).

|ID T06|Decisión|
|---|---|
|F1|Conservar en papelera hasta eliminación manual, sin caducidad.|
|F2|Enviar la ficha activa deja vacía la selección.|
|F3|Restaurar conserva la selección sin abrir la ficha.|
|F4|Operaciones individuales.|
|T1|Puerto interno con precondiciones dentro de la transacción.|
|T2|Tres entregas y tres PR independientes.|
|T3|Comparar estado vigente y aceptar el límite A→B→A sin historial.|
|S1|Guardado previo obligatorio coordinado en B.|
|S2|Consultar ante incertidumbre sin repetir escrituras ni añadir recibos.|
|S3|Confirmar el envío y reforzar la confirmación definitiva en C.|
|S4|Proteger borradores y altas inciertas.|
|V1|Acciones visibles y separadas.|
|V2|Papelera dentro del selector.|
|V3|Mostrar ID completo, fechas y revisión.|
|V4|Diseño adaptable y accesible, con foco seguro.|
|X1|Restauración directa desde papelera sin Deshacer automático.|
|X2|Distinguir estados vacíos y evitar regenerar Wololo.|
|Q1|Automatizar y registrar plataformas pendientes.|
|E1|0 €/mes adicionales.|

## F03-T07 · Intercambio JSON

El propietario aprueba las 19 opciones A del [plan original](UROBOROS-F03-T07-Planificacion.md#ae-decisiones-pendientes). Solo autoriza implementar A y abrir su PR. Los límites requieren medición. Sin permiso de fusión.

- T07-F1 Individual y todos los disponibles, cubre cambio de equipo.
- T07-F2 Selectiva de una en una, protege novedades.
- T07-F3 Solo disponibles, evita rescate accidental.
- T07-I1 Siempre nueva, respeta historia desconocida.
- T07-I2 Nombre literal e ID visible, fiel.
- T07-X1 Conservar incluso nula, menor efecto.
- T07-T1 Persistida tras drenaje, coherente.
- T07-A1 Puerto dedicado sobre V2, atomicidad.
- T07-J1 Sobre V1 y lista de registros, lector común.
- T07-S1 Claves estrictas y avisos manuales, evita pérdidas.
- T07-S2 Medir y aplicar simetría, protege ida y vuelta.
- T07-S3 Validar y releer, sin firma ni garantía de origen.
- T07-R1 Consulta por ID en memoria, evita reenvío.
- T07-V1 Panel único y atajo de ficha, menos saturación.
- T07-V2 Nombre neutro y UTC, privacidad.
- T07-C1 Selector y descarga nativos, cobertura amplia.
- T07-Q1 Cuatro PR, revisión acotada.
- T07-Q2 Automática y humana bloqueantes, física de seguimiento.
- T07-E1 APIs nativas y dependencias actuales, sin altas.
