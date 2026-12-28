> Plan aprobado por el propietario. DC3-01 a DC3-05 opción A, OBS-C2-04 incluida. Una PR. Las propuestas y referencias al estado previo se reproducen como antecedente. Rigen las DT y DV de DECISIONES.md.

# UROBOROS — F03-T05.C3
## Planificación de la integración definitiva del asistente de creación

Sergio, vamos a realizar la planificación aquí, manteniendo nuestro sistema de trabajo habitual. Cuando apruebes el diseño y las decisiones técnicas, prepararemos el prompt de implementación para Codex.

Esta entrega representa un hito importante. **Al finalizar C3, el ciclo completo de creación y utilización de personajes estará operativo dentro de la aplicación.**

He comprobado el estado de GitHub, la integración continua, el repositorio local y los contratos técnicos de las entregas anteriores. No he modificado ningún archivo.

---

# 1. Resumen ejecutivo

F03-T05.C3 tiene tres objetivos fundamentales:

1. **Integrar el asistente de creación** dentro de la aplicación principal.
2. **Guardar definitivamente los personajes**, garantizando la integridad de sus datos.
3. **Permitir empezar a jugar inmediatamente** después de crear un personaje.

Actualmente disponemos de prácticamente todas las piezas necesarias. El trabajo consiste principalmente en conectarlas de forma segura.

| Característica | Valoración |
|---|---|
| Complejidad técnica | Alta |
| Complejidad visual | Media |
| Riesgo sobre datos existentes | Alto si se implementa incorrectamente |
| Necesidad de nuevas reglas del juego | Ninguna |
| Necesidad del catálogo completo | Ninguna |
| Necesidad de Supabase | Ninguna |
| Nuevas dependencias previstas | Ninguna |
| Coste adicional previsto | **0 €/mes** |
| Entregas internas propuestas | 3 |
| Pull Requests propuestas | 1 |

---

# 2. Estado oficial del proyecto

## 2.1. Verificación realizada

| Parámetro | Resultado |
|---|---|
| Repositorio | [Nanashy16/uroboros-character](https://github.com/Nanashy16/uroboros-character) |
| Última entrega | F03-T05.C2 |
| [Pull Request #13](https://github.com/Nanashy16/uroboros-character/pull/13) | ✅ Fusionada |
| Método de fusión | ✅ Merge commit |
| Rama `main` local | ✅ Sincronizada |
| Rama `main` remota | ✅ Verificada |
| Modificaciones locales pendientes | Ninguna |
| [GitHub Actions posterior](https://github.com/Nanashy16/uroboros-character/actions/runs/52173456788) | ✅ Success |

**SHA oficial de partida para F03-T05.C3**

```text
dac6b8afbb81b64d7a0501e6ec15b6acb0968c3f
```

He comprobado que el merge commit tiene como padres el anterior `main` y el SHA autorizado de C2. Su contenido coincide con la versión auditada.

## 2.2. Línea base de regresión

He consultado directamente los registros de GitHub Actions.

| Comprobación | Resultado |
|---|---:|
| Pruebas ejecutadas | 248 |
| Satisfactorias | **248** |
| Fallidas | 0 |
| Omitidas | 0 |
| Canceladas | 0 |
| ESLint | ✅ |
| TypeScript | ✅ |
| Compilación | ✅ |

No he vuelto a ejecutar las pruebas durante esta planificación. Los resultados corresponden a la integración continua posterior a la fusión.

---

# 3. Qué tenemos construido actualmente

| Componente | Estado | Procedencia |
|---|---|---|
| Modelo independiente de personaje | ✅ | F02 |
| Motor de reglas | ✅ | F02 |
| Guardado local IndexedDB | ✅ | F03-T02 |
| Guardado automático | ✅ | F03-T03 |
| Gestión de sesiones | ✅ | F03-T03 |
| Selector de personajes | ✅ | F03-T04 |
| Construcción y validación de personajes | ✅ | F03-T05.A |
| Creación y selección atómica | ✅ | F03-T05.B |
| Asistente visual | ✅ | F03-T05.C1 |
| Recuperación de borradores | ✅ | F03-T05.C1 |
| Formularios funcionales | ✅ | F03-T05.C2 |
| Integración definitiva | ⏳ | F03-T05.C3 |

### Hallazgos técnicos relevantes

La revisión del código actual ha identificado cuatro aspectos que debemos resolver durante C3:

- El asistente funciona actualmente mediante una entrada de desarrollo separada.
- La recuperación de borradores está condicionada al contexto de previsualización.
- La sesión dispone de la función de creación, pero su contexto interno todavía necesita una vía segura de integración con la interfaz.
- Los formularios conservan determinados números como texto provisional, mientras que la creación definitiva exige valores correctamente interpretados.

Este último punto es especialmente importante. Una ficha que supera la revisión visual debe poder completar la creación utilizando exactamente los mismos datos validados.

---

# 4. Experiencia de usuario definitiva

Propongo que la aplicación tenga tres puntos principales de acceso a la creación.

| Situación | Acceso |
|---|---|
| Primera vez que utilizas la aplicación | Pantalla de bienvenida |
| Ya tienes un personaje abierto | Selector de personajes |
| Tienes personajes guardados sin selección activa | Pantalla de selección |

La recuperación de borradores actuará como un flujo adicional cuando corresponda.

## Flujo general propuesto

```mermaid
flowchart TD
    A["Abrir UROBOROS"] --> B{"¿Hay una ficha activa?"}
    B -->|Sí| C["Partida"]
    B -->|No| D{"¿Primera ejecución?"}
    D -->|Sí| E["Bienvenida"]
    D -->|No| F["Selector de personajes"]
    C --> F
    E --> G["Crear personaje"]
    E --> H["Probar con Wololo"]
    H --> C
    F --> G
    G --> I{"¿Existe un borrador?"}
    I -->|Sí| J["Recuperar o descartar"]
    I -->|No| K["Elegir modalidad"]
    J --> L["Asistente"]
    K --> L
    L --> M["Revisión final"]
    M --> N{"¿Datos válidos?"}
    N -->|No| L
    N -->|Sí| O["Confirmar creación"]
    O --> P["Guardar y seleccionar"]
    P --> Q{"¿Resultado confirmado?"}
    Q -->|Sí| C
    Q -->|No| R["Recuperación segura"]
```

---

# 5. Diseño de las pantallas

Las siguientes propuestas son representaciones funcionales conceptuales. Mantendremos la estética oscura y dorada aprobada en C1 y C2.

## 5.1. Pantalla de bienvenida

Aparecerá únicamente cuando la aplicación determine que se trata de una primera ejecución.

### Diseño propuesto

> ## UROBOROS
> **El Mundo Eterno**
>
> ### Bienvenido a Uroboros
>
> Crea tu primer personaje o introduce la ficha de un personaje que ya esté participando en una campaña.
>
> **[ Crear personaje ]**
>
> [ Probar con Wololo ]
>
> *Tus personajes se guardarán localmente en este navegador.*

### Comportamiento

- «Crear personaje» abre el asistente.
- «Probar con Wololo» conserva la funcionalidad de demostración existente.
- No se crea ningún personaje automáticamente.
- No se solicita registro.
- No se solicita conexión a Internet.

**Mi propuesta:** mantener Wololo como demostración secundaria y dar protagonismo a la creación del personaje propio.

---

## 5.2. Selector de personajes

Mantendremos la distribución existente y añadiremos el acceso a la creación.

### Ejemplo conceptual

> ## Mis personajes
>
> **[ ＋ Crear personaje ]**
>
> ---
>
> **Wololo** · Personaje activo
> Última modificación: 27/12/2026
> [ En uso ]
>
> ---
>
> **Elara**
> Elfa
> Última modificación: 26/12/2026
> [ Abrir personaje ]
>
> ---
>
> [ Cerrar ]

Los nombres y fechas son ilustrativos.

### Comportamiento

Al pulsar «Crear personaje»:

1. Se comprueba el estado del personaje activo.
2. Se protege cualquier modificación pendiente.
3. Se cierra el selector.
4. Se abre el asistente a pantalla completa.
5. Se conserva la referencia al personaje anterior.

Si cancelas la creación, podrás regresar al personaje que estabas utilizando.

---

## 5.3. Elección de modalidad

Se conservará la pantalla aprobada en C1.

| Ficha nueva | Transcribir una ficha |
|---|---|
| Crear un personaje desde cero. | Introducir un personaje existente. |
| Datos iniciales manuales. | Datos actuales de campaña. |
| Sin valores de Wololo. | Sin valores de Wololo. |

Ambas modalidades compartirán los siete apartados y las mismas garantías de validación.

No incorporaremos una distribución automática de atributos, experiencia, equipo inicial o dinero mientras no dispongamos de las reglas verificadas correspondientes.

---

## 5.4. Recuperación del borrador

### Diseño conceptual

> ## Tienes una ficha sin terminar
>
> **Elara**
> Modalidad: Ficha nueva
> Último apartado: Equipo e inventario
> Progreso: Paso 4 de 7
>
> **[ Recuperar borrador ]**
>
> [ Revisar antes de continuar ]
>
> [ Descartar borrador ]
>
> [ Volver ]

La revisión previa seguirá siendo de solo lectura.

### Comportamiento según el borrador

| Situación | Tratamiento |
|---|---|
| Borrador válido | Recuperar |
| Borrador incompleto | Continuar donde se dejó |
| Borrador aplazado | Conservar apartados pendientes |
| Borrador corrupto | Informar y permitir descarte confirmado |
| Versión incompatible | Conservar hasta decisión expresa |
| Contexto anterior diferente | Revisar y solicitar nueva autorización |
| Creación incierta | Comprobar el resultado antes de continuar |
| Almacenamiento temporal no disponible | Advertir y trabajar en memoria |

Los borradores antiguos de la previsualización permanecerán separados de los borradores reales de producción. No se convertirán automáticamente en personajes.

---

# 6. Revisión final y creación definitiva

Esta será la principal modificación visual de C3.

## 6.1. Ficha incompleta

> ## Revisión final
>
> **Elara**
>
> Revisa los datos antes de crear tu personaje.
>
> | Apartado | Estado | Acción |
> |---|---|---|
> | Identidad | 🟢 Completo | Editar |
> | Atributos y habilidades | 🟢 Completo | Editar |
> | Experiencia y dinero | 🟡 Aviso | Revisar |
> | Equipo e inventario | 🟢 Completo | Editar |
> | Capacidades | 🟢 Completo | Editar |
> | Recursos y combate | 🔴 Error | Corregir |
>
> **Queda un error que debes corregir.**
>
> [ Atrás ] · [ Crear personaje — deshabilitado ]

## 6.2. Ficha válida

> ## Revisión final
>
> **Elara**
>
> 🟢 Todos los campos obligatorios están completos.
>
> 🟡 Hay dos advertencias que puedes consultar antes de continuar.
>
> [ Ver resumen completo ]
>
> [ Atrás ] · **[ Crear personaje ]**

Los avisos no bloqueantes seguirán permitiendo la creación.

## 6.3. Confirmación expresa

Al pulsar «Crear personaje» aparecerá un diálogo.

> ### ¿Crear a Elara?
>
> El personaje se guardará en este navegador y pasará a ser tu personaje activo.
>
> Tu personaje anterior permanecerá guardado.
>
> Puedes cambiar de personaje posteriormente desde el selector.
>
> [ Volver a revisar ] · **[ Confirmar creación ]**

Cuando no exista un personaje anterior se omitirá la frase correspondiente.

## 6.4. Creación en curso

> ### Creando personaje…
>
> Estamos guardando tu ficha.
>
> Espera hasta que termine la operación.

Durante este proceso:

- Se deshabilitará la confirmación repetida.
- Se impedirá modificar el borrador enviado.
- Se bloquearán las acciones incompatibles.
- Se mantendrá el estado de la operación aunque React vuelva a renderizar la pantalla.
- Se protegerá la recuperación ante una interrupción.

## 6.5. Creación satisfactoria

Tras confirmar el guardado, se abrirá directamente la pantalla de Partida.

Se mostrará temporalmente el mensaje:

> ✓ Elara se ha creado correctamente.

**No propongo una pantalla intermedia de celebración ni un botón adicional para empezar a jugar.** La decisión DV-12 ya establece la apertura directa de Partida.

---

# 7. Cancelación y protección del trabajo realizado

## 7.1. Cancelación sin datos introducidos

El usuario regresará directamente a la pantalla de origen.

## 7.2. Cancelación con modificaciones

> ### ¿Quieres salir de la creación?
>
> Puedes conservar el borrador para continuar más tarde en esta pestaña.
>
> **[ Seguir editando ]**
>
> [ Conservar borrador y salir ]
>
> [ Descartar borrador ]

## 7.3. Destino al cancelar

| Origen | Destino propuesto |
|---|---|
| Primera ejecución | Bienvenida |
| Selector con personaje activo | Selector anterior |
| Sin selección activa | Selector |
| Recuperación iniciada desde Partida | Personaje anterior, si sigue siendo compatible |
| Contexto cambiado externamente | Resolución segura de sesión |

La operación «Conservar borrador y salir» exigirá comprobar que la última versión se ha guardado correctamente.

Si únicamente está disponible la memoria, el usuario recibirá una advertencia explícita sobre la posible pérdida de datos.

---

# 8. Arquitectura técnica propuesta

La arquitectura existente permite abordar C3 sin introducir un nuevo sistema de almacenamiento.

```mermaid
flowchart TD
    A["Aplicación principal"] --> B["Coordinación de creación"]
    A --> C["Sesión del personaje activo"]
    B --> D["Asistente C1 y C2"]
    D --> E["Borrador temporal"]
    E --> F["Validación y construcción"]
    F --> G["Motor de reglas"]
    B --> C
    C --> H["Servicio de creación de B"]
    F --> H
    H --> I["Transacción IndexedDB V2"]
    I --> J["Personaje guardado"]
    I --> K["Selección actualizada"]
    J --> L["Sesión confirmada"]
    K --> L
    L --> M["Partida"]
```

## 8.1. Responsabilidades

| Componente | Responsabilidad |
|---|---|
| `App` | Gestionar la pantalla activa y los accesos |
| `Selector` | Permitir iniciar una creación |
| Coordinador de creación | Mantener el intento y gestionar su confirmación |
| `CharacterCreation` | Presentar el asistente |
| `Forms` y `Review` | Editar y revisar datos |
| `editor.ts` | Interpretar y validar entradas |
| `build.ts` | Construir el personaje |
| `session.ts` | Coordinar operaciones y conflictos |
| `character-repository.ts` | Ejecutar la transacción definitiva |
| `temporary.ts` | Conservar y recuperar borradores |

## 8.2. Tres garantías arquitectónicas fundamentales

### A. Un único identificador por intento

El identificador se genera una sola vez.

Se conservará durante:

- Navegación.
- Edición.
- Recuperación.
- Reintentos compatibles.
- Fallos de almacenamiento.
- Comprobación de resultados inciertos.

No se generará uno nuevo automáticamente ante un error.

### B. Una única interpretación de los datos

La vista de revisión y la creación definitiva deberán utilizar la misma interpretación de las entradas.

He comprobado que actualmente `inspectDraft` trabaja con una copia normalizada para validar, mientras que `session.creator` recibe un borrador y vuelve a construirlo.

C3 deberá garantizar que los números introducidos como texto se entreguen correctamente interpretados a la operación definitiva.

Ejemplo:

| Entrada | Interpretación definitiva |
|---|---|
| `4,50` | 4,5 |
| `002` | 2 |
| `-1` en un atributo permitido | −1 |
| Campo obligatorio vacío | Pendiente |
| Máximo seleccionado expresamente | Máximo calculado |

Se mantendrán las correcciones de precisión realizadas en C2.

### C. Separación entre personaje activo y borrador

El borrador nunca deberá utilizar el estado editable del personaje activo como almacenamiento provisional.

Si estás jugando con Wololo y empiezas a crear a Elara, todos los cambios realizados durante la creación pertenecerán exclusivamente a Elara.

---

# 9. Creación atómica y persistencia definitiva

La operación ya implementada en F03-T05.B constituye una de las principales garantías de seguridad del proyecto.

## Secuencia de creación

| Orden | Operación |
|---:|---|
| 1 | Comprobar que la sesión permite confirmar |
| 2 | Capturar una copia estable del borrador |
| 3 | Interpretar los campos numéricos |
| 4 | Ejecutar la validación definitiva |
| 5 | Comprobar el identificador del intento |
| 6 | Proteger la recuperación ante una interrupción |
| 7 | Resolver el guardado pendiente del personaje anterior |
| 8 | Verificar que el contexto continúa siendo compatible |
| 9 | Iniciar la transacción de creación |
| 10 | Insertar el nuevo personaje |
| 11 | Actualizar la selección activa en la misma transacción |
| 12 | Confirmar la finalización de la transacción |
| 13 | Adoptar el personaje en la sesión |
| 14 | Retirar el borrador temporal de forma segura |
| 15 | Abrir Partida |

Si el guardado del personaje anterior no puede completarse, la creación del nuevo personaje se detendrá antes de enviarse.

Si la retirada del borrador falla después de una creación confirmada, se conservará el éxito de la creación y se gestionará separadamente el problema de limpieza.

### Contratos que se mantienen

- `CharacterRecordV1`.
- `CharacterRepository`.
- IndexedDB V2.
- Identificadores retirados.
- Revisiones de personajes.
- Guardado automático.
- Selección compartida.
- Motor de reglas existente.

No he identificado una necesidad justificada de modificar el esquema físico de IndexedDB para esta entrega.

---

# 10. Gestión de sesiones y concurrencia

Este es el apartado técnicamente más delicado de C3.

## 10.1. Personaje anterior con cambios pendientes

Supongamos que estás utilizando a Wololo, modificas sus puntos de vida y, antes de que termine el guardado automático, decides crear otro personaje.

La aplicación deberá:

1. Mantener los cambios de Wololo.
2. Comprobar que su guardado puede finalizar correctamente.
3. Impedir que otra operación incompatible se ejecute simultáneamente.
4. Crear el nuevo personaje cuando el contexto sea seguro.

Si el guardado anterior falla, se mostrará:

> No se han podido guardar los últimos cambios de tu personaje actual. Resuelve este problema antes de crear otro personaje.

## 10.2. Dos pestañas abiertas

| Situación | Comportamiento |
|---|---|
| Otra pestaña cambia de personaje | Detener la confirmación hasta resolver el contexto |
| Otra pestaña modifica el personaje anterior | Comprobar su revisión |
| Otra pestaña elimina el personaje anterior | Mostrar conflicto |
| Dos pestañas intentan crear el mismo borrador | Impedir duplicación mediante el ID |
| Otra pestaña crea un personaje diferente | Revalidar la selección |
| Cambio externo A-B-A | Mantener la limitación documentada de OBS-B01 |

## 10.3. Conservación de INC-B01

He revisado la implementación de `session.creator`.

La planificación mantiene las siguientes obligaciones:

- Capturar la operación desde un contexto válido.
- Conservar la función de confirmación fuera del borrador.
- No recrearla en cada renderizado.
- Bloquear la confirmación mientras una lectura compatible está en curso.
- Permitir un nuevo intento expreso cuando termine la lectura y el contexto siga siendo válido.
- Invalidar operaciones anteriores cuando corresponde.
- No trasladar automáticamente una intención de creación a otra sesión.

La interfaz necesitará conocer de forma segura el origen de la creación. Actualmente `creationOrigin()` es una función interna de la sesión. Propongo proporcionar al coordinador una captura controlada del origen y la operación, sin exponer el estado mutable interno de la sesión.

---

# 11. Borradores y protección frente a interrupciones

Aquí aparece una decisión que quiero que valoremos especialmente.

Actualmente utilizamos `sessionStorage` como almacenamiento temporal.

Esto permite conservar el trabajo durante una recarga en la misma pestaña, pero no garantiza su recuperación después de cerrar completamente el navegador.

## Alternativas

| Característica | Temporal actual | Persistente en IndexedDB | Sistema híbrido |
|---|---|---|---|
| Recargar página | ✅ | ✅ | ✅ |
| Cerrar navegador y volver otro día | Sin garantía | ✅ En condiciones normales | ✅ En condiciones normales |
| Trabajar sin conexión | ✅ | ✅ | ✅ |
| Independencia entre pestañas | Alta | Requiere coordinación | Requiere coordinación |
| Complejidad | Baja | Media | Alta |
| Impacto sobre arquitectura | Mínimo | Moderado | Elevado |
| Coste adicional | 0 € | 0 € | 0 € |

### Mi recomendación técnica

Mantener el sistema temporal aprobado durante C3 y registrar la persistencia duradera de borradores como una mejora posterior.

Crear una ficha completa puede llevar bastante tiempo, especialmente si estás transcribiendo un personaje avanzado. Considero que poder continuar otro día sería una mejora valiosa para el producto.

Sin embargo, incorporarla ahora ampliaría el alcance, introduciría nuevas decisiones sobre migración y concurrencia y exigiría revisar las garantías ya auditadas.

En ningún caso presentaremos al usuario un borrador temporal como si estuviera guardado permanentemente.

---

# 12. Matriz de errores y recuperación

| ID  | Situación                         | Mensaje al usuario                                                | Respuesta segura                 |
| --- | --------------------------------- | ----------------------------------------------------------------- | -------------------------------- |
| E01 | Datos incompletos                 | «Completa los campos pendientes.»                                 | Volver a editar                  |
| E02 | Datos inválidos                   | «Hay datos que debes corregir.»                                   | Identificar errores              |
| E03 | Guardado anterior fallido         | «No se pudieron guardar los últimos cambios.»                     | Resolver guardado anterior       |
| E04 | IndexedDB no disponible           | «No podemos acceder al almacenamiento local.»                     | Conservar borrador y reintentar  |
| E05 | Espacio insuficiente identificado | «No hay suficiente espacio disponible.»                           | Liberar espacio y reintentar     |
| E06 | Error de lectura                  | «No se pudo comprobar el estado de los personajes.»               | Repetir lectura                  |
| E07 | Transacción abortada              | «No se ha podido crear el personaje.»                             | Conservar intento                |
| E08 | ID ocupado                        | «Ya existe un registro con este identificador.»                   | Comprobar registro               |
| E09 | ID retirado                       | «Este identificador ya no está disponible.»                       | Impedir reutilización            |
| E10 | Conflicto de revisión             | «Tu personaje anterior ha cambiado.»                              | Resolver conflicto               |
| E11 | Cambio de selección               | «La selección ha cambiado en otra pestaña.»                       | Revalidar sesión                 |
| E12 | Personaje anterior eliminado      | «El personaje anterior ya no está disponible.»                    | Recuperación explícita           |
| E13 | Doble pulsación                   | «Creando personaje…»                                              | Mantener una sola operación      |
| E14 | Recarga durante creación          | «Hay una creación pendiente de comprobación.»                     | Inspeccionar resultado           |
| E15 | Respuesta perdida                 | «No hemos podido confirmar el resultado.»                         | Comprobar sin repetir            |
| E16 | Error después de guardar          | «El personaje se ha guardado, pero no se ha podido abrir.»        | Reabrir sin recrear              |
| E17 | Fallo al retirar borrador         | «El personaje está creado. No se pudo retirar la copia temporal.» | Impedir reutilización accidental |
| E18 | Sesión cerrada                    | «Debemos volver a comprobar la sesión.»                           | Recargar su estado               |

Los mensajes específicos de cuota o de identificador retirado se utilizarán únicamente si la capa de persistencia puede acreditar esa causa. En caso contrario, se mostrará un mensaje general.

## Resultado incierto

El escenario más peligroso se produce cuando el personaje podría haberse guardado correctamente, pero la aplicación no recibe la confirmación.

Resultado incierto → consultar registro y selección. Sin lectura, conservar y repetir lectura. Sin ID, revisar contexto y retirada antes de evaluar reintento seguro. Con ID, comprobar datos. Si coinciden, ofrecer recuperación explícita de sesión. En conflicto, proteger el borrador.

Se mantendrá la limitación OBS-B02. Incluso cuando coincidan los datos, el sistema actual no dispone de un recibo persistente que demuestre inequívocamente la autoría de una operación.

**Nunca deberá repetirse automáticamente una creación cuyo resultado sea incierto.**

---

# 13. Observaciones y deuda técnica

Clasificación propuesta:

- **A:** necesaria para la seguridad de C3.
- **B:** conveniente dentro de C3.
- **C:** aplazable.
- **D:** resuelta, requiere regresión.

| Referencia | Descripción                        | Clasificación | Tratamiento                                                            |
| ---------- | ---------------------------------- | ------------- | ---------------------------------------------------------------------- |
| INC-B01    | Captura durante reanudación        | D             | Mantener garantías                                                     |
| INC-C1-01  | Descarte con comprobación fallida  | D             | Regresión                                                              |
| INC-C1-02  | Consulta de solo lectura           | D             | Regresión                                                              |
| INC-C2-01  | Precisión decimal                  | D             | Validar también al crear                                               |
| INC-C2-02  | Recursos negativos                 | D             | Regresión                                                              |
| OBS-B01    | Cambio externo A-B-A               | A/C           | Proteger dentro del contrato actual y aplazar una solución estructural |
| OBS-B02    | Autoría sin recibo persistente     | A/C           | Recuperación conservadora y aplazar recibos persistentes               |
| OBS-B03    | Validaciones multidispositivo      | B             | Ampliar evidencias disponibles                                         |
| OBS-C1-01  | Resolución de apartados pendientes | D             | Regresión                                                              |
| OBS-C1-02  | Duplicación nativa de pestañas     | B             | Prueba específica                                                      |
| OBS-C1-03  | Límites de sessionStorage          | A             | Informar correctamente                                                 |
| OBS-C2-01  | Mensajes numéricos                 | D             | Regresión                                                              |
| OBS-C2-02  | Salmos completos personalizados    | C             | Entrega posterior                                                      |
| OBS-C2-03  | Dispositivos físicos               | B             | Validación visual y funcional                                          |
| OBS-C2-04  | Cantidad equipada negativa         | B             | Corrección menor, pendiente de aprobación                              |

La clasificación técnica distingue entre gestionar correctamente una limitación existente y eliminarla definitivamente mediante cambios arquitectónicos.

---

# 14. Compatibilidad y diseño multidispositivo

## Distribución propuesta

| Elemento     | Ordenador          | Tablet             | Smartphone        |
| ------------ | ------------------ | ------------------ | ----------------- |
| Bienvenida   | Centrada           | Centrada           | Vertical          |
| Selector     | Diálogo amplio     | Adaptativo         | Pantalla compacta |
| Asistente    | Navegación lateral | Selector superior  | Selector superior |
| Formularios  | Dos columnas       | Adaptativos        | Una columna       |
| Revisión     | Tarjetas y resumen | Tarjetas           | Vertical          |
| Confirmación | Diálogo centrado   | Diálogo adaptativo | Diálogo vertical  |
| Errores      | Junto al campo     | Junto al campo     | Junto al campo    |

### Requisitos de accesibilidad

- Navegación completa mediante teclado.
- Restitución del foco al cancelar.
- Foco inicial en la acción segura de los diálogos.
- Mensajes de error asociados al campo correspondiente.
- Información de estado independiente del color.
- Botones táctiles con objetivos de al menos 44 × 44 píxeles.
- Ausencia de desplazamiento horizontal involuntario.
- Compatibilidad con ampliación de texto.
- Botones accesibles cuando se abre el teclado virtual.
- Comunicación accesible del proceso de creación.

### Resoluciones mínimas para las pruebas

| Resolución  | Referencia          |
| ----------- | ------------------- |
| 320 × 568   | Smartphone pequeño  |
| 375 × 667   | Smartphone compacto |
| 390 × 844   | Smartphone estándar |
| 430 × 932   | Smartphone grande   |
| 768 × 1024  | Tablet vertical     |
| 1024 × 768  | Tablet horizontal   |
| 1366 × 768  | Portátil            |
| 1920 × 1080 | Escritorio          |

Además de las dimensiones simuladas, deberán diferenciarse las evidencias obtenidas en Chrome, Safari, Firefox, iPhone, iPad y Android.

---

# 15. Archivos y componentes afectados

La siguiente distribución es una propuesta. Los nombres definitivos deberán ajustarse a las convenciones del repositorio.

## Archivos existentes

| Archivo                                       | Actuación prevista                             |
| --------------------------------------------- | ---------------------------------------------- |
| `src/app/App.tsx`                             | Integrar el asistente y la apertura de Partida |
| `src/app/Selector.tsx`                        | Incorporar el acceso a creación                |
| `src/application/session.ts`                  | Facilitar la captura segura del contexto       |
| `src/application/creation/editor.ts`          | Compartir la normalización definitiva          |
| `src/application/creation/temporary.ts`       | Separar almacenamiento real y de desarrollo    |
| `src/features/creation/CharacterCreation.tsx` | Integrar cancelación y confirmación reales     |
| `src/features/creation/Forms.tsx`             | Incorporar la revisión definitiva              |
| `src/features/creation/creation.css`          | Adaptar nuevos estados y diálogos              |
| `src/features/creation/preview.tsx`           | Mantener el aislamiento de desarrollo          |
| `tests/wizard-production.test.mjs`            | Actualizar las garantías de producción         |
| `docs/DECISIONES.md`                          | Registrar decisiones aprobadas                 |

## Nuevos archivos propuestos

| Archivo                         | Responsabilidad                      |
| ------------------------------- | ------------------------------------ |
| `CreationCoordinator.tsx`       | Coordinar asistente y sesión         |
| `CreationConfirmation.tsx`      | Confirmación y procesamiento         |
| `CreationRecovery.tsx`          | Recuperación de resultados inciertos |
| `creation-integration.test.mjs` | Pruebas de integración               |
| `creation-production.test.mjs`  | Recorridos reales de producción      |
| `docs/F03-T05-C3.md`            | Documentación técnica y trazabilidad |

### Elementos que debemos proteger

No se prevén cambios funcionales en:

- Fórmulas del motor de reglas.
- Modelo definitivo del personaje.
- Esquema físico de IndexedDB.
- Contrato general del repositorio.
- Catálogos.
- Datos de Wololo.
- Gestión de personajes eliminados.

Cualquier necesidad de modificar estos elementos deberá justificarse antes de implementarla.

---

# 16. División de la implementación

## C3.1 — Accesos, navegación e integración con la sesión

**Complejidad: media-alta.**

Objetivos:

- Incorporar el botón de creación.
- Adaptar la bienvenida.
- Integrar el selector.
- Abrir el asistente en producción.
- Gestionar correctamente el origen.
- Separar los borradores de producción y desarrollo.
- Resolver la cancelación y el retorno.
- Mantener la sesión anterior protegida.

**Condición de finalización:** poder entrar y salir del asistente desde todos los puntos autorizados sin perder información ni crear personajes todavía.

## C3.2 — Confirmación y creación definitiva

**Complejidad: alta.**

Objetivos:

- Normalizar los datos.
- Incorporar la confirmación.
- Integrar la fábrica.
- Coordinar la sesión.
- Utilizar la creación atómica.
- Impedir duplicados.
- Gestionar los errores conocidos.
- Adoptar el personaje creado.
- Abrir Partida.

**Condición de finalización:** poder crear un personaje válido y comprobar que permanece guardado y seleccionado.

## C3.3 — Recuperación, concurrencia y regresión

**Complejidad: alta.**

Objetivos:

- Gestionar resultados inciertos.
- Proteger operaciones interrumpidas.
- Comprobar varias pestañas.
- Verificar la recuperación de borradores.
- Validar la interacción con el guardado automático.
- Revisar accesibilidad.
- Ejecutar pruebas de producción.
- Documentar resultados y limitaciones.

**Condición de finalización:** acreditar el funcionamiento completo y seguro de la entrega antes de someterla a auditoría.

## ¿Una o varias Pull Requests?

| Alternativa                      | Ventajas                                | Inconvenientes                                          |
| -------------------------------- | --------------------------------------- | ------------------------------------------------------- |
| Una PR con tres bloques internos | Integración coherente y una sola fusión | Revisión más extensa                                    |
| Dos PR                           | Revisiones intermedias                  | Posible estado funcional incompleto                     |
| Tres PR                          | Cambios pequeños                        | Mayor carga de integración y dependencia entre entregas |

**Recomiendo una única Pull Request con tres bloques internos y commits diferenciados.**

Así evitaremos publicar en `main` un asistente parcialmente conectado o una creación que todavía no disponga de mecanismos completos de recuperación.

---

# 17. Plan de pruebas y criterios de aceptación

La línea base obligatoria será de 248 pruebas.

Existe una prueba actual que comprueba expresamente que los módulos del asistente no forman parte de producción. Su condición debe adaptarse porque precisamente C3 introduce esa funcionalidad.

La nueva prueba deberá verificar que producción incluye el asistente real y excluye la entrada exclusiva de desarrollo, las claves de demostración y los mecanismos de prueba.

Este cambio deberá quedar documentado para evitar que se interprete como una reducción de cobertura.

## Matriz mínima de aceptación

Cada criterio tendrá una prueba o evidencia identificada con el mismo número. Los criterios marcados con **B** serán bloqueantes y los marcados con **S** quedarán sujetos a seguimiento y aceptación expresa.

### A. Acceso y navegación

| ID | Escenario y acción               | Resultado exigido                   | Evidencia   | Tipo |
| -- | -------------------------------- | ----------------------------------- | ----------- | ---- |
| 01 | Primera instalación              | Bienvenida sin personaje automático | Navegador   | B    |
| 02 | Elegir Wololo                    | Crear copia independiente           | IndexedDB   | B    |
| 03 | Crear desde bienvenida           | Abrir asistente                     | Navegador   | B    |
| 04 | Crear desde selector             | Conservar personaje anterior        | Integración | B    |
| 05 | Crear sin selección              | Abrir asistente correctamente       | Navegador   | B    |
| 06 | Cancelar sin cambios             | Regresar al origen                  | Navegador   | B    |
| 07 | Cancelar con modificaciones      | Solicitar decisión                  | Navegador   | B    |
| 08 | Intentar crear durante conflicto | Bloqueo seguro                      | Integración | B    |

### B. Formularios y validación

| ID | Escenario y acción         | Resultado exigido        | Evidencia   | Tipo |
| -- | -------------------------- | ------------------------ | ----------- | ---- |
| 09 | Ficha nueva completa       | Validación satisfactoria | Integración | B    |
| 10 | Transcripción completa     | Validación satisfactoria | Integración | B    |
| 11 | Campos pendientes          | Impedir confirmación     | Navegador   | B    |
| 12 | Advertencias permitidas    | Permitir confirmar       | Navegador   | B    |
| 13 | Decimal con coma           | Conservar valor          | Unitaria    | B    |
| 14 | Pérdida de precisión       | Rechazar entrada         | Unitaria    | B    |
| 15 | Recursos negativos         | Mostrar error            | Unitaria    | B    |
| 16 | Recursos al máximo         | Calcular correctamente   | Motor       | B    |
| 17 | Equipamiento personalizado | Conservar entradas       | Integración | B    |
| 18 | Milagro individual         | No conceder salmo        | Integración | B    |
| 19 | Capacidad manual           | Mostrar tras crear       | Navegador   | B    |
| 20 | Volver desde revisión      | Conservar datos          | Navegador   | B    |

### C. Creación definitiva

| ID | Escenario y acción      | Resultado exigido         | Evidencia      | Tipo |
| -- | ----------------------- | ------------------------- | -------------- | ---- |
| 21 | Confirmar creación      | Insertar una ficha        | IndexedDB      | B    |
| 22 | Cancelar confirmación   | No escribir               | IndexedDB      | B    |
| 23 | Doble pulsación         | Una sola creación         | Integración    | B    |
| 24 | ID ocupado              | Impedir sobrescritura     | IndexedDB      | B    |
| 25 | ID retirado             | Impedir reutilización     | IndexedDB      | B    |
| 26 | Fallo en transacción    | Reversión completa        | IndexedDB      | B    |
| 27 | Crear primer personaje  | Actualizar instalación    | IndexedDB      | B    |
| 28 | Crear segundo personaje | Conservar primero         | IndexedDB      | B    |
| 29 | Nombre repetido         | Permitir ID independiente | Integración    | B    |
| 30 | Creación satisfactoria  | Abrir Partida             | Navegador      | B    |
| 31 | Reiniciar navegador     | Recuperar personaje       | Navegador real | B    |
| 32 | Abrir selector          | Mostrar nueva ficha       | Navegador      | B    |

### D. Sesiones y recuperación

| ID | Escenario y acción             | Resultado exigido                    | Evidencia    | Tipo |
| -- | ------------------------------ | ------------------------------------ | ------------ | ---- |
| 33 | Guardado anterior pendiente    | Esperar correctamente                | Integración  | B    |
| 34 | Guardado anterior fallido      | Detener creación                     | Integración  | B    |
| 35 | Cambio externo de selección    | Detectar incompatibilidad observable | Dos pestañas | B    |
| 36 | Revisión externa               | Proteger contexto                    | Dos pestañas | B    |
| 37 | Personaje anterior eliminado   | Resolver conflicto                   | Integración  | B    |
| 38 | Recarga durante creación       | Revisar resultado                    | Navegador    | B    |
| 39 | Respuesta perdida              | No repetir automáticamente           | Integración  | B    |
| 40 | Coincidencia de ID y contenido | Recuperación explícita               | Integración  | B    |
| 41 | Fallo de lectura posterior     | Mantener incertidumbre               | Integración  | B    |
| 42 | Borrador incompatible          | Evitar adopción automática           | Unitaria     | B    |
| 43 | Consulta de borrador           | Cero escrituras                      | Navegador    | B    |
| 44 | Descarte fallido               | Preservar recuperación               | Navegador    | B    |
| 45 | Fallo al limpiar tras éxito    | No duplicar personaje                | Integración  | B    |
| 46 | React StrictMode               | No repetir operaciones               | Navegador    | B    |
| 47 | Reanudación compatible         | Mantener mismo intento               | Integración  | B    |
| 48 | Operación obsoleta             | Ignorar respuesta antigua            | Integración  | B    |

### E. Calidad y dispositivos

| ID | Escenario y acción             | Resultado exigido                    | Evidencia | Tipo |
| -- | ------------------------------ | ------------------------------------ | --------- | ---- |
| 49 | Teclado                        | Recorrido completo                   | Navegador | B    |
| 50 | Diálogos                       | Gestión correcta del foco            | Navegador | B    |
| 51 | Resoluciones simuladas         | Sin solapamientos ni desbordamientos | Geometría | B    |
| 52 | Compilación de producción      | Asistente real integrado             | Build     | B    |
| 53 | Vista previa                   | Exclusión de mecanismos de prueba    | Build     | B    |
| 54 | Regresión                      | Conservar garantías anteriores       | CI        | B    |
| 55 | Documentación                  | Trazabilidad completa                | Revisión  | B    |
| 56 | Safari y Firefox               | Comprobar compatibilidad disponible  | Manual    | S    |
| 57 | iPhone, iPad y Android         | Verificar dispositivos reales        | Manual    | S    |
| 58 | Teclado virtual                | Campos y botones accesibles          | Manual    | S    |
| 59 | Duplicación nativa de pestañas | Comprobar comportamiento real        | Manual    | S    |
| 60 | Suspensión móvil               | Comprobar recuperación               | Manual    | S    |

**Total propuesto: 60 criterios de aceptación.**

- 55 criterios bloqueantes.
- 5 criterios de seguimiento.
- 248 pruebas anteriores como referencia.
- Nuevas pruebas automatizadas según la cobertura necesaria.

Los criterios de seguimiento no permitirán aceptar silenciosamente una pérdida de datos o un defecto grave descubierto durante las pruebas.

---

# 18. Riesgos principales

| Riesgo                                          | Impacto | Prevención                                  |
| ----------------------------------------------- | ------- | ------------------------------------------- |
| Duplicación de personajes                       | Crítico | ID estable y transacción atómica            |
| Pérdida de cambios del personaje anterior       | Crítico | Esperar guardado y comprobar revisión       |
| Confirmación de un resultado incierto           | Crítico | Inspección y recuperación explícita         |
| Pérdida del borrador                            | Alto    | Guardado temporal verificado                |
| Diferencia entre revisión y creación            | Alto    | Normalización compartida                    |
| Conflictos entre pestañas                       | Alto    | Revalidación del origen                     |
| Regresión de funciones anteriores               | Alto    | Suite de regresión y CI                     |
| Incorporación de código de prueba en producción | Medio   | Comprobación del build                      |
| Problemas de teclado móvil                      | Medio   | Pruebas de interacción                      |
| Exceso de mensajes técnicos                     | Medio   | Mensajes comprensibles y acciones concretas |

---

# 19. Decisiones que requieren tu aprobación

He identificado **cinco decisiones nuevas** que merece la pena resolver antes de implementar. El resto queda cubierto por las decisiones anteriores.

## DC3-01 — Persistencia de los borradores

| Opción                        | Descripción                                                              |
| ----------------------------- | ------------------------------------------------------------------------ |
| **A. Temporal — Recomendada** | Mantener sessionStorage y estudiar borradores permanentes posteriormente |
| B. Permanente                 | Incorporar ahora borradores en IndexedDB                                 |
| C. Híbrida                    | Guardado temporal y posibilidad de conservar borradores permanentemente  |

**Mi elección: A.**

Es la opción de menor riesgo para terminar la integración actual. La opción C merece consideración en una entrega posterior.

Coste adicional previsto: 0 €.

## DC3-02 — Comportamiento al cancelar

| Opción                                  | Descripción                                                                               |
| --------------------------------------- | ----------------------------------------------------------------------------------------- |
| **A. Regresar al origen — Recomendada** | Volver exactamente al contexto desde el que se inició la creación, si sigue siendo válido |
| B. Regresar siempre a Partida           | Abrir directamente el personaje anterior cuando exista                                    |
| C. Regresar siempre al selector         | Mostrar el listado de personajes cuando corresponda                                       |

**Mi elección: A.**

Es el comportamiento más predecible y conserva el contexto del usuario.

Coste adicional previsto: 0 €.

## DC3-03 — Confirmación definitiva

| Opción                                       | Descripción                                          |
| -------------------------------------------- | ---------------------------------------------------- |
| **A. Diálogo de confirmación — Recomendada** | Pulsar «Crear personaje» y confirmar en un diálogo   |
| B. Confirmación integrada                    | Casilla de confirmación y botón final en la revisión |
| C. Confirmación mediante escritura           | Escribir el nombre del personaje para confirmar      |

**Mi elección: A.**

Ofrece una protección suficiente frente a pulsaciones accidentales sin complicar innecesariamente la experiencia.

Coste adicional previsto: 0 €.

## DC3-04 — Corrección de OBS-C2-04

| Opción                                   | Descripción                                                            |
| ---------------------------------------- | ---------------------------------------------------------------------- |
| **A. Corregir durante C3 — Recomendada** | Detectar cantidades equipadas negativas aunque falte la cantidad total |
| B. Aplazar                               | Mantener la observación hasta otra entrega                             |

**Mi elección: A.**

Es una corrección localizada, coherente con la realizada sobre PV y PM, y directamente relacionada con la validación definitiva.

Se incorporará como cambio identificado y acompañado de pruebas específicas.

Coste adicional previsto: 0 €.

## DC3-05 — Borrador exclusivamente en memoria

Esta decisión afecta a los casos en los que `sessionStorage` no está disponible y el almacenamiento definitivo sí funciona.

| Opción                                        | Descripción                                                                |
| --------------------------------------------- | -------------------------------------------------------------------------- |
| **A. Permitir con advertencia — Recomendada** | Permitir crear tras advertir de la protección limitada ante interrupciones |
| B. Bloquear creación                          | Exigir disponibilidad del almacenamiento temporal antes de confirmar       |
| C. Guardado alternativo                       | Implementar un mecanismo persistente adicional                             |

**Mi elección: A.**

El usuario podrá terminar su ficha evitando perder el trabajo ya realizado. Se exigirá una confirmación específica y se mantendrá la protección frente a duplicados mediante el identificador y la transacción definitiva.

Debe quedar claro que, ante una recarga que elimine completamente el estado en memoria, no podremos garantizar la recuperación del intento.

Coste adicional previsto: 0 €.

---

# 20. Propuesta definitiva de aprobación

Mi recomendación conjunta es la siguiente:

| Decisión                 | Opción recomendada                               |
| ------------------------ | ------------------------------------------------ |
| DC3-01                   | A — Borrador temporal                            |
| DC3-02                   | A — Regreso al origen                            |
| DC3-03                   | A — Diálogo de confirmación                      |
| DC3-04                   | A — Corregir OBS-C2-04                           |
| DC3-05                   | A — Permitir creación en memoria con advertencia |
| Organización             | Una PR con tres bloques internos                 |
| Coste adicional previsto | **0 €**                                          |
