# UROBOROS Character Manager · F03-T07
**Planificación de exportación, importación y copias JSON · 29/12/2026 · propuesta para el propietario · solo lectura**

## A. Resumen ejecutivo
1. Preparar una copia individual o una colección de todos los disponibles. Verificarla con el propio lector antes de ofrecer la descarga.
2. Recuperar una ficha cada vez, como copia nueva y previa confirmación. Preservar el original, la selección y la papelera.
3. Separar la restauración de la instalación. Una colección conserva contenido jugable, pero no recupera la historia de eliminaciones. Coste adicional previsto 0 €/mes.

## B. Verificación del estado oficial
[Repositorio](https://github.com/Nanashy16/uroboros-character) · [main comprobada](https://github.com/Nanashy16/uroboros-character/commit/b7c575bf18ca2df8dfa4a15c9fb9adb40145f33f) · [PR 18](https://github.com/Nanashy16/uroboros-character/pull/18) · [CI](https://github.com/Nanashy16/uroboros-character/actions/runs/52507501788/job/162444627021).

SHA íntegro **b7c575bf18ca2df8dfa4a15c9fb9adb40145f33f**. La consulta de main por GitHub, la copia local t04 limpia y el checkout del registro de Actions coinciden. Otra copia local acaba en 2446978 y queda descartada. Job Quality checks satisfactorio, lint, pruebas, TypeScript y compilación correctos. Log con 442 pruebas, 442 satisfactorias, 0 fallos y 0 omitidas. Cancelaciones cero según parte del propietario. No se repitió la suite. La búsqueda de ejecuciones por SHA no devolvió filas, se verificó la ejecución indicada por ID y su log. No se certifica que no existan otras ejecuciones.

**Diferencia de fechas de evidencia.** El parte posterior declara T06 cerrada, 89/89 bloqueantes y cero incidencias bloqueantes. [T06.C](https://github.com/Nanashy16/uroboros-character/blob/b7c575bf18ca2df8dfa4a15c9fb9adb40145f33f/docs/F03-T06-C.md) conserva cortes previos, incluidos CA06-044 (lector), 047 (visual), 066 (posfusión), ocho seguimientos físicos y la corrección INC-T06C-03. La CI acredita regresión, no valoración humana. Se mantiene el cierre comunicado sin atribuirse una nueva auditoría de esas 89 evidencias. No hay divergencia de SHA.

## C. Recuperación de la planificación original
Contexto histórico recuperado de «Planificación FASE 03» del 23/12, en resumen, distingue nueve tareas, T07 intercambio JSON versionado con validación previa y rechazo seguro, T08 recuperación y migraciones, T09 auditoría y cierre. La respuesta histórica menciona uno o todos y comparar sin pérdidas. No se obtuvo el acta literal completa ni una lista original numerada de CA07. No equiparar aquella propuesta a autorización de restaurar una base.

Extractos de Fase 01 consultados mediante sus tres informes DOCX. El técnico identifica T-02, versionado y backup. La matriz F-16 registra la carencia inicial. La hoja de ruta vincula intercambio y conservación. Su numeración inicial no sustituye la secuencia posterior. Revisión dirigida de [docs](https://github.com/Nanashy16/uroboros-character/tree/b7c575bf18ca2df8dfa4a15c9fb9adb40145f33f/docs) y [src](https://github.com/Nanashy16/uroboros-character/tree/b7c575bf18ca2df8dfa4a15c9fb9adb40145f33f/src), no auditoría exhaustiva de todas las líneas ni de actas externas. T00 cubre CI, T01 contrato, T02 almacenamiento y futuro backup, T03 sesión, T04 selección, T05-A/B/C1/C2/C3 y C3-planificacion creación, T06-A/B/C eliminación, auditorías y foco. Los antecedentes de T06 se recuperaron parcialmente por documentación y cierre comunicado.

## D. Alcance aprobado recuperado
[DECISIONES.md](https://github.com/Nanashy16/uroboros-character/blob/b7c575bf18ca2df8dfa4a15c9fb9adb40145f33f/docs/DECISIONES.md) establece D-10 IndexedDB, D-11 autoguardado, revisiones, errores y backups versionados, D-12 Actions, D-13 creación manual, D-14 papelera y D-15 duplicado como copia con nuevo ID. [T02](https://github.com/Nanashy16/uroboros-character/blob/b7c575bf18ca2df8dfa4a15c9fb9adb40145f33f/docs/F03-T02.md) exige para un futuro backup integral selección, fichas, papelera y unión de retiradas. Es una condición de diseño, sin fecha de entrega acreditada.

Conservar D-01–09, las 16 técnicas y 13 visuales de T05 y las 19 de T06 conforme al encargo. No se certificó el texto histórico de cada una. Si una decisión literal recuperada discrepa, suspender la parte afectada y elevarla al propietario. No hay reglas nuevas ni páginas del manual empleadas. Se mantiene VLatest verificado, decisiones normativas, PDF anterior, Wololo y Tabla Rasa en ese orden.

## E. Inventario de funcionalidades existentes
- CharacterRecordV1 envuelve Character. IndexedDB abre versión 2 con characters y settings. CharacterRepository ofrece list(active/trash), getById, save, moveToTrash, restore, deletePermanently y lectura/escritura de selección. La clave retirada es el par retiredCharacterId e ID con valor true. getById nulo por sí solo no prueba disponibilidad.
- save con expectativa nula crea en revisión 1. Crear y seleccionar usa createAndSelectSession. localCreation y localTrash aíslan operaciones especializadas. La sesión agrupa cambios a 500 ms con límite de 2 s y drain espera lecturas y guardados. La lista se ordena mediante selection.ts.
- JSON.parse y stringify sirven para estado temporal de creación y comparaciones. No se identificó un contrato de intercambio de usuario. El borrador, intento incierto, foco, avisos y temporizadores no son la ficha. createCharacterId usa crypto.randomUUID. Validadores de persistencia comprueban propiedades propias, tipos, esquema, ID, fechas y revisión. El constructor de borradores contiene controles adicionales y transformaciones, por lo que no debe reconstruir importaciones.

## F. Diferencias y necesidades
| Función | Clasificación | Límite |
|---|---|---|
|Exportar una|Original confirmado|Ficha íntegra versionada|
|Importar una|Original confirmado|Validar antes, D-15 y comparación|
|Exportar varias|Antecedente uno/todos, ampliación recomendada pendiente de ratificar|Todos los disponibles, subconjunto arbitrario opcional|
|Backup integral|Futuro fuera de alcance inmediato|Política T02 vinculante si se desarrolla|
|Restauración integral|Futura independiente|Nunca implícita|
|Recuperación de contenido|Necesidad imprescindible para reutilizar la copia|Desde colección, una por confirmación, ampliación vinculada a colección|
|Transferencia manual|Necesidad de portabilidad|El usuario traslada el archivo|
|Copias automáticas|Futuras fuera de alcance|Sin tareas de fondo ni envíos|

## G. Perímetro propuesto
A–D incluyen individual y, si se ratifica, colección con recuperación selectiva. Sin recuperación masiva ni papelera exportable por separado. Sin sincronización, cuentas, autenticación, servidor, Supabase, conectores, persistencia alternativa, gestión de máster, partidas compartidas, editor integral, cambios normativos ni deuda ajena. La descarga contiene texto legible por quien tenga el archivo.

## H. Casos de uso
**Reglas incorporadas a cada fila.** X guarda pendientes y captura sin alterar ID, revisión ni fechas salvo el guardado ordinario. I valida según P, compara contexto y confirma. Genera ID distinto, revisión 1, creación y actualización UTC del alta y deletedAt nulo. X e I conservan selección incluso nula. C aplica X a todos e I al elegido. Cada prueba exige comparación R, antes/después de settings y evidencia indicada. En rechazo no se crea nada.

|Caso e inicio|Acción y control|Resultado y mensaje|Riesgo y recuperación|Evidencia|
|---|---|---|---|---|
|A PC con ficha|X, trasladar, I en iPhone desde Archivos|«Copia importada»|Archivo remoto sin descargar, hacerlo local|Archivo PC y lectura iOS|
|B iPhone con ficha|X en Safari, I en PC|«Copia importada»|Vista previa del sistema, guardar primero|Archivo real y comparación PC|
|C antes de partida|X con cambios, revisar revisión|«Descarga iniciada»|Interrupción, verificar en Descargas y repetir X|Lectura de bytes|
|D perfil perdido|I desde copia externa en perfil nuevo|«Se creará una ficha nueva»|Sin archivo no hay recuperación local garantizada, buscar otra copia|Perfil aislado reiniciado|
|E equipo nuevo|C, revisar número y elegir sucesivamente|«Importar esta ficha»|Omisión, cotejar lista|Inventario de origen y destino|
|F historia|X antes y después, comparar horas y revisión|«Copia preparada»|Sobrescribir archivo, conservar ambos|Dos archivos distintos|
|G otro jugador|I con texto externo, validar y leer|«Revisa el origen»|Datos falsos, cancelar|Texto inerte y cero red de archivo|
|H homónimo|I comparar ID y nombre|«Ya existe ese nombre»|Confusión, mostrar ID y fecha|Dos filas distinguibles|
|I mismo archivo|I otra vez con nueva confirmación|«Se añadirá otra copia»|Doble toque, bloquear intento consumido|Una alta por consentimiento|
|J copia antigua|I comparar revisiones del mismo ID|«La versión local se conserva»|Retroceso, cancelar o comparar copias|Original intacto|
|K retirado|I comprobar marca|«Recuperarás el contenido con otro ID»|Resurrección, mantener marca|Clave antes y después|
|L en papelera|I comprobar deletedAt local|«La ficha seguirá en papelera»|Confundir con restaurar, cancelar y acudir a papelera|Dos estados distintos|
|M origen libre|I validar ID desconocido|«Se asignará un ID nuevo»|Confundir con sincronización, explicar independencia|ID distinto incluso sin colisión|
|N integral externa|Rechazar tipo integral en V1|«Restauración integral no disponible»|Pérdida masiva, conservar archivo y usar colección compatible si existe|Cero escrituras|
|O app cargada|X e I locales en modo avión|«Copia preparada» y «Copia importada»|Archivo solo en nube, volver con archivo local|Red desconectada y recarga de datos posterior|

## I. Formato JSON versionado
Sobre cerrado UTF-8. Obligatorios format literal uroboros, kind character o collection, formatVersion entero 1, exportedAt UTC, app literal uroboros-character y records. Una ficha exacta para character, una o más para collection, sin IDs repetidos. appVersion opcional informativo, omitir mientras package.json sea 0.0.0 sin versión pública acreditada. Identidad original solo en character.id. Cada elemento contiene exactamente CharacterRecordV1 con sus seis campos obligatorios. deletedAt debe ser null en ambos tipos. Fechas originales y revisión son informativas y válidas. Estado de papelera derivado de deletedAt. Compatibilidad por tipo y versiones, sin metadatos de instalación ni versión normativa supuesta. Ver R para opcionales. Dos ejemplos completos sintéticos de estructura, sin afirmar legalidad de juego ni ejecución del validador.

```json
{
  "format": "uroboros",
  "kind": "character",
  "formatVersion": 1,
  "exportedAt": "2026-12-29T12:00:00Z",
  "app": "uroboros-character",
  "records": [
    {
      "schemaVersion": 1,
      "createdAt": "2026-12-01T10:00:00Z",
      "updatedAt": "2026-12-28T11:00:00Z",
      "revision": 4,
      "deletedAt": null,
      "character": {
        "id": "demo-01",
        "identity": {
          "name": "Bruma",
          "race": "R",
          "ethics": "E",
          "mentality": "M",
          "style": "S",
          "biography": "Línea 1\nÁrbol 🦉"
        },
        "racialTraits": [],
        "progression": {
          "totalXp": 10,
          "availableXp": 4,
          "ethicsXp": 2,
          "mentalityXp": 2,
          "styleXp": 2
        },
        "attributes": {
          "strength": {
            "value": 2,
            "skills": []
          },
          "dexterity": {
            "value": 2,
            "skills": []
          },
          "vitality": {
            "value": 2,
            "skills": []
          },
          "intelligence": {
            "value": 2,
            "skills": []
          },
          "wisdom": {
            "value": 2,
            "skills": []
          },
          "energy": {
            "value": 2,
            "skills": []
          }
        },
        "resources": {
          "health": {
            "current": 3,
            "maximum": 5
          },
          "mana": {
            "current": 2,
            "maximum": 4
          }
        },
        "combat": {
          "initiative": 1,
          "dodge": 1,
          "physicalProtection": 0,
          "magicalProtection": {
            "fire": 0,
            "water": 0,
            "light": 0,
            "arcane": 0,
            "earth": 0,
            "wind": 0,
            "darkness": 0
          }
        },
        "equipment": {
          "armor": []
        },
        "inventory": [
          {
            "id": "i1",
            "name": "Cuerda",
            "category": "Objetos Varios",
            "quantity": 2,
            "equippedQuantity": 0
          }
        ],
        "talents": [],
        "miracles": [],
        "masteries": [],
        "money": 0
      }
    }
  ]
}
```

```json
{
  "format": "uroboros",
  "kind": "collection",
  "formatVersion": 1,
  "exportedAt": "2026-12-29T12:00:00Z",
  "app": "uroboros-character",
  "records": [
    {
      "schemaVersion": 1,
      "createdAt": "2026-12-01T10:00:00Z",
      "updatedAt": "2026-12-28T11:00:00Z",
      "revision": 4,
      "deletedAt": null,
      "character": {
        "id": "demo-01",
        "identity": {
          "name": "Bruma",
          "race": "R",
          "ethics": "E",
          "mentality": "M",
          "style": "S",
          "biography": "Línea 1\nÁrbol 🦉"
        },
        "racialTraits": [],
        "progression": {
          "totalXp": 10,
          "availableXp": 4,
          "ethicsXp": 2,
          "mentalityXp": 2,
          "styleXp": 2
        },
        "attributes": {
          "strength": {
            "value": 2,
            "skills": []
          },
          "dexterity": {
            "value": 2,
            "skills": []
          },
          "vitality": {
            "value": 2,
            "skills": []
          },
          "intelligence": {
            "value": 2,
            "skills": []
          },
          "wisdom": {
            "value": 2,
            "skills": []
          },
          "energy": {
            "value": 2,
            "skills": []
          }
        },
        "resources": {
          "health": {
            "current": 3,
            "maximum": 5
          },
          "mana": {
            "current": 2,
            "maximum": 4
          }
        },
        "combat": {
          "initiative": 1,
          "dodge": 1,
          "physicalProtection": 0,
          "magicalProtection": {
            "fire": 0,
            "water": 0,
            "light": 0,
            "arcane": 0,
            "earth": 0,
            "wind": 0,
            "darkness": 0
          }
        },
        "equipment": {
          "armor": []
        },
        "inventory": [
          {
            "id": "i1",
            "name": "Cuerda",
            "category": "Objetos Varios",
            "quantity": 2,
            "equippedQuantity": 0
          }
        ],
        "talents": [],
        "miracles": [],
        "masteries": [],
        "money": 0
      }
    },
    {
      "schemaVersion": 1,
      "createdAt": "2026-12-01T10:00:00Z",
      "updatedAt": "2026-12-28T11:00:00Z",
      "revision": 4,
      "deletedAt": null,
      "character": {
        "id": "demo-02",
        "identity": {
          "name": "Niebla",
          "race": "R",
          "ethics": "E",
          "mentality": "M",
          "style": "S"
        },
        "racialTraits": [],
        "progression": {
          "totalXp": 10,
          "availableXp": 4,
          "ethicsXp": 2,
          "mentalityXp": 2,
          "styleXp": 2
        },
        "attributes": {
          "strength": {
            "value": 2,
            "skills": []
          },
          "dexterity": {
            "value": 2,
            "skills": []
          },
          "vitality": {
            "value": 2,
            "skills": []
          },
          "intelligence": {
            "value": 2,
            "skills": []
          },
          "wisdom": {
            "value": 2,
            "skills": []
          },
          "energy": {
            "value": 2,
            "skills": []
          }
        },
        "resources": {
          "health": {
            "current": 3,
            "maximum": 5
          },
          "mana": {
            "current": 2,
            "maximum": 4
          }
        },
        "combat": {
          "initiative": 1,
          "dodge": 1,
          "physicalProtection": 0,
          "magicalProtection": {
            "fire": 0,
            "water": 0,
            "light": 0,
            "arcane": 0,
            "earth": 0,
            "wind": 0,
            "darkness": 0
          }
        },
        "equipment": {
          "armor": []
        },
        "inventory": [
          {
            "id": "i1",
            "name": "Cuerda",
            "category": "Objetos Varios",
            "quantity": 2,
            "equippedQuantity": 0
          }
        ],
        "talents": [],
        "miracles": [],
        "masteries": [],
        "money": 0
      }
    }
  ]
}
```

**Contraejemplos independientes.** `{"format":"uroboros"}` incompleto. `{"records":[` truncado. Primer ejemplo con formatVersion 2 incompatible, con revision 0 inválido, con deletedAt distinto de null fuera del perfil o con dos claves id ambiguo.

## J. Exportación individual
Desde Personajes → Archivos, elegir disponible por nombre e ID o el activo preseleccionado. Desde la ficha, acceso al mismo panel con ese ID. Sin selección permitir elegir otro. Sin disponibles ofrecer solo importación. En papelera explicar «Restaura la ficha antes de exportarla». No presentar el borrador como personaje.

|Fuente|Ventaja|Riesgo y resolución|
|---|---|---|
|A memoria|Incluye lo último visible|Puede ser provisional o conflictivo, excluir|
|B último guardado|Lectura rápida|Puede omitir cambios, excluir como acceso ordinario|
|C después de guardar|Revisión comprobable|Puede esperar o fallar, preferida|
|D rescate de memoria|Ayudaría ante fallo persistente|Requiere otro tipo y garantías, aplazar|

Reservar sesión para preparar, esperar guardado en marcha y drenar incluso al exportar otra ficha. Si hay error, conflicto o creación abierta, mantener cambios y ofrecer volver. Comparar origen y revisión objetivo dentro de lectura consistente. Aceptar solo el avance causado por el guardado propio. Copiar, liberar, serializar, releer bytes y comparar íntegramente. Mostrar revisión y hora de esa instantánea. Cambios posteriores no reescriben el archivo preparado. Invalidar al cambiar de objetivo. Cancelar descarta preparación, nunca revierte un guardado. Dos pestañas pueden leer instantáneas coherentes distintas. Repetir descarga usa los mismos bytes, actualizar exige nueva preparación. No tocar metadatos ni selección.

## K. Importación individual
1. Abrir Archivos → Importar personaje → Elegir archivo. Comprobar tamaño antes de leer. Identificar extensión y MIME orientativos, decodificar, analizar sintaxis y claves, comprobar tipo, versión, estructura, contenido y compatibilidad. Validar toda la colección antes de elegir una ficha.
2. Inspección local de solo lectura de ID, retirada, estado, revisión, homónimos y selección. Mostrar vista previa con consecuencias. Vincular bytes privados inmutables, índice, generación, revisión, avisos y selección al intento. No volver a abrir la ruta. Cambiar archivo, opción o contexto anula el consentimiento. No iniciar autoguardado por previsualizar.
3. «Importar como copia» consume la intención una sola vez. Reservar sesión, drenar si procede. Si el guardado cambia la referencia mostrada, regenerar vista previa y exigir consentimiento nuevo. Generar ID seguro y comprobar condiciones dentro de la transacción S. Confirmar al completarse, validar el resultado, refrescar lista, resaltar el nuevo ID y ofrecer «Abrir copia» mediante la selección ordinaria. Un error de refresco solo habilita relectura.

## L. Identidad, duplicados y revisiones
A siempre nuevo simplifica el intercambio y evita interpretar archivos antiguos como continuidad. B conservar el libre facilita rastreo, pero la ausencia de marca no prueba historia completa. C separar intercambio e integral permite una futura restauración controlada. Propuesta A para intercambio y C como frontera. Ninguna actualización por coincidencia ni comparación de autoridad por fecha.

|Situación del ID de origen|Tratamiento|
|---|---|
|Libre, seleccionado, disponible no seleccionado|Mostrar estado y revisión local si existe. Crear otro ID en todos los casos|
|Papelera o retirado|Advertir específicamente. No mover, borrar ni reutilizar|
|Inválido o duplicado dentro del lote|Rechazar documento completo|
|Reservado por creación conocida o alta incierta|Esperar resolución. Una reserva en otra pestaña invisible no se presupone detectable|
|Mismo nombre, distinto ID|Avisar sin bloquear. Comparar para avisos nombre recortado y normalizado NFC sin distinguir mayúsculas, preservar texto original|
|Revisión anterior, igual o superior|Solo informar si coincide el ID. No fusionar atributos|
|Colisión del ID generado|Abortar, preparar intento nuevo sin reemplazo|

Conservar nombre sin sufijo persistente. Mostrar «Copia» solo como resultado de la operación. Mantener fecha, ID y revisión de origen en archivo y vista previa, sin historial persistente de procedencia. No guardar datos del dispositivo. Reimportar voluntariamente genera otra ficha. Para Supabase harán falta propiedad, identidad remota y resolución expresa de conflictos. El ID del archivo no otorga permisos.

## M. Copia integral
Una colección contiene fichas disponibles. Una copia integral futura requiere otro tipo versionado, lectura única coherente de ambos almacenes, todas las disponibles y eliminadas con fechas, selección válida o nula, conjunto de marcas de retirada y configuración persistente expresamente permitida. Reconstruir claves y estados derivados. Conservar preferencias receptoras salvo contrato aprobado. Excluir metadatos de instalación, cachés, secretos, borradores, intenciones, operaciones en curso y memoria. Bloquear si hay pendientes irresolubles. No volcar settings indiscriminadamente.

## N. Restauración y recuperación
|Política|Ventaja|Coste, riesgo y control|
|---|---|---|
|A solo instalación vacía|Evita pisar fichas|Medio-alto. Comprobar también papelera y marcas. Vacía no prueba historia|
|B acumular|Protege lo local|Medio. Ocupa más y duplica, una alta atómica por confirmación|
|C sustituir|Reproduce un corte histórico|Muy alto. Puede borrar novedades. Exigir autorización separada, copia previa y bloqueo de clientes obsoletos|
|D selectiva|Permite rescatar una ficha|Medio. Validar todo, mostrar alcance parcial, conservar pendientes fuera del archivo|
|E entrega futura|Aísla riesgo sistémico|Aplaza reconstrucción exacta. Preferida para integral|

Propuesta B+D para contenido, E para instalación. Restauración integral futura exige validar todo, calcular conflictos y espacio, conservar unión de retiradas, impedir retrocesos de revisión, revalidar clientes y aplicar todo o nada. Una marca prevalece sobre la instantánea. Si no puede garantizarse aislamiento, abortar. No vaciar primero ni usar múltiples altas como restauración atómica. Cuota estimada no asegura éxito.

## O. Papelera
Retención manual indefinida. Restaurar localmente conserva identidad y sigue el flujo T06. Una copia anterior de Bruma recupera su contenido con otra identidad. Si el archivo individual declara papelera, rechazarlo sin convertirlo en disponible. Un archivo externo sobrevive al borrado definitivo y debe gestionarlo quien lo conserve. No eliminar marcas al importar ni crear una marca de origen por leer un archivo externo.

## P. Seguridad y validación
Tratar el archivo como datos no fiables. Sin ejecución, carga de enlaces, fusión genérica de objetos ni envío. Leer File.arrayBuffer tras control de bytes, TextDecoder UTF-8 fatal, admitir un BOM inicial. Examinar tokens con límites antes de construir el árbol, reconocer escapes y claves repetidas decodificadas en cada objeto. JSON.parse solo perdería la primera clave repetida. Rechazar claves de prototipo, propiedades desconocidas, tipos erróneos, números no finitos, enteros inseguros en contadores enteros, pérdida numérica detectable y Unicode no emparejado. Mostrar HTML como texto, aislar direccionalidad de nombres e IDs. No registrar contenido sensible.

|Límite propuesto para calibración|Motivo y condición|
|---|---|
|1 ficha individual, colección hasta 1000 inicialmente|Una elección por alta. Medir coste de lista, no truncar|
|4 MiB individual, 16 MiB colección como umbrales de ensayo|Hay varias representaciones en memoria. Medir rendimiento y memoria en móvil antes de fijar topes|
|Profundidad 12 contenedores desde raíz 1|El recorrido records → ficha → character → attributes → atributo → skills → elemento cabe con margen. Recalcular desde esquema si cambia|
|Cadenas y colecciones internas|Sin recorte ni techo de juego inventado. Ensayar 256 KiB por texto y 10 000 elementos por lista, medir total de nodos y memoria. En producción acotar por bytes y presupuesto medido antes de materializar|

No convertir umbrales provisionales en restricciones definitivas sin medir ejemplos máximos sintéticos, casos históricos permitidos y margen real. Si no caben fichas legítimas, revisar estrategia de lectura y límites antes de liberar. Misma política en ambos sentidos, fallo explícito antes de ofrecer un archivo no reimportable. En colección excesiva ofrecer exportaciones individuales sin anunciar copia total. Validador estructural separado de coherencia operativa y de legalidad normativa. Detecta daños visibles, no un número alterado todavía válido. Sin firma, checksum, autenticación ni antitrampas en V1. Suma de control futura solo para corrupción accidental.

## Q. Compatibilidad
Despachar por format, kind y formatVersion, luego schemaVersion por registro. La versión de la app es descriptiva, la física 2 queda local, la revisión corresponde a una ficha y la normativa no se deduce. V1 lee V1. Rechazar versiones antiguas sin conversor, futuras o campos adicionales sin perderlos. Conservar archivo y recomendar lector compatible. Una migración futura aprobada trabajará en copia, validará origen y destino, detallará cada transformación y mantendrá archivos de referencia de las versiones soportadas. No modificar IndexedDB ni CharacterRecordV1.

## R. Equivalencia
|Datos de Character|Invariante|
|---|---|
|identity y racialTraits|Nombre, raza, ética, mentalidad, estilo, biografía opcional y rasgos con ID, nombre y descripción literales|
|attributes|strength, dexterity, vitality, intelligence, wisdom y energy con value y skills ordenadas de id, name, value|
|progression y money|totalXp, availableXp, ethicsXp, mentalityXp, styleXp y dinero, incluidos ceros y decimales admitidos|
|resources|health y mana con current y maximum guardados incluso si un cálculo difiere|
|combat|initiative, dodge, physicalProtection y magicalProtection con fire, water, light, arcane, earth, wind, darkness|
|inventory|id, name, category, tier opcional, quantity y equippedQuantity. Proteger cantidades equipadas y agotamiento admitido por el juego en ejecución|
|equipment|mainHand y secondaryHand opcionales con id, name, tier, impact y damage. armor con id, name, tier y durability|
|talents, miracles, masteries|id, name y campos opcionales description, requirements, actionType, source. Preservar manuales sin sustituir por catálogo|
|ruleModifiers opcional|penalty, bonus, reducción y multiplicador de máximos de vida y maná, bonus y reducción de iniciativa, bonus de equipo y temporal de esquiva y reducción. Preservar ausencias|

Los IDs internos conservan valor y ámbito. Detectar duplicados ambiguos dentro de colección y armas con el mismo ID. No inventar una clave foránea entre inventory y equipment. Verificar relaciones reales en uso. No aplicar automáticamente todas las restricciones de creación a fichas jugadas. Rechazar incoherencias demostradas como equipado negativo o superior al total. Advertir sobre capacidad manual sin eliminarla. Sin campos independientes añadidos de especializaciones, efectos, estados o salmos completos. Recalcular solo vistas derivadas mediante motor existente, nunca sobrescribir el valor persistido al importar.

Oráculo de prueba independiente. Comparar registro original y leído sin exclusiones. Tras el alta comparar profundamente Character salvo id, mismas claves opcionales, orden de listas, textos y números. Verificar por separado ID nuevo, revisión 1, fechas nuevas, schemaVersion 1 y deletedAt nulo. Comparar estadísticas calculadas con el mismo motor y comprobar que ninguna otra ficha cambió. Cualquier pérdida bloquea.

## S. Sesión y concurrencia
Lectura de archivo y validación pura concurrentes. Reserva corta exclusiva de la sesión para preparar X o confirmar I, compartida con select, creación, papelera, recuperación y cierre. No retener una transacción durante diálogos. Mantener el coordinador en App aunque se desmonte el panel. Antes de escribir comprobar generación, reserva, origen, revisión, selección y conjunto de coincidencias mostradas. En una transacción readwrite sobre characters y settings releer condiciones, marcas e ID destino, insertar solo con alta exclusiva y esperar complete. Si aparece nuevo homónimo desde la vista previa, exigir revisión nueva. Dos pestañas con igual contexto deben detectar la nueva coincidencia. Dos consentimientos independientes posteriores sí permiten dos copias. No se garantiza deduplicación global de archivos.

- Archivo nuevo, cierre, suspensión o cambio externo invalidan la preparación. Tras resume revalidar incluso si la señal llegó durante el envío. StrictMode no inicia escrituras desde efectos. Ignorar efectos visuales obsoletos sin perder resultado transaccional.
- Antes de enviar, cancelar libera reserva. Tras enviar, bloquear confirmación y cancelación engañosa. Abort acreditado permite preparar de nuevo. Si se perdió respuesta, conservar ID destino y contenido esperado en memoria. «Comprobar resultado» solo lee ficha, selección y marca. Coincidencia exacta indica ficha compatible observada, no demuestra autoría. Ausencia, cambio, papelera o retirada requieren explicar el estado, nunca recrear automáticamente.
- Si complete fue confirmado y falla la lista, mantener éxito y repetir solo lectura. Tras recarga o cierre puede perderse el intento. Revisar lista y papelera antes de otra alta. Sin recibo persistente no prometer exactamente una vez entre reinicios. No limpiar borradores ni usar sessionStorage como recibo.

## T. Diseño visual
Barra de Personajes con «Crear», «Archivos» y acceso independiente a papelera. Acciones visibles en cada tarjeta facilitan descubrirlas pero aumentan altura y pasos de teclado. Menú por tarjeta oculta opciones y repite controles. Pantalla independiente añade navegación. Se propone panel integrado de archivos con barra única, sin mover las acciones destructivas. En móvil una columna, en escritorio detalle junto a lista. Usar iconos con texto y no depender del color.

|Estado|Texto y acción|Foco y salida|
|---|---|---|
|Entrada|«Archivos de personajes», «Importar personaje», «Exportar personaje», «Copiar todos los disponibles»|Título, Tab al primer control, Escape al origen|
|Vacío|«No hay personajes disponibles para exportar»|Importar disponible|
|Elección|«Elegir archivo JSON»|Selector nativo, cancelar vuelve al botón|
|Lectura|«Comprobando archivo…»|Estado anunciado, cancelar invalida lectura|
|Vista previa|Nombre, ID origen, fechas, revisión, lista de avisos y «Se añadirá una ficha independiente. Tu selección no cambiará»|Título y después Cancelar, nunca confirmar por defecto|
|Colisiones|«Ya existe este ID», «Coincide el nombre», «ID retirado. Solo se recuperará el contenido»|Vincular aviso al botón de confirmación|
|Envío|«Importando…»|Estado estable y controles de envío bloqueados|
|Resultado|«Copia importada», «Abrir copia», «Volver a personajes»|Resultado y después fila por ID|
|Incertidumbre|«No sabemos si se añadió la copia», «Comprobar resultado»|Alerta y consulta sin alta|
|Exportación|«Copia preparada», «Descargar JSON», «Descarga iniciada. Comprueba el archivo en Descargas»|Enlace nativo y retorno al control|
|Errores|Mensajes de Y|Alerta asociada a la acción correctiva, conservar contexto|

Evitar diálogos modales superpuestos. Tab y Mayús+Tab dentro del panel, foco visible y restaurado a la entrada o título si desaparece. Escape anterior al envío. No anunciar dos veces. Sin entrada integral mientras no se apruebe.

## U. Descargas
Propuesta UROBOROS_Personaje_2026-12-29_183012Z_v1.json o UROBOROS_Coleccion_2026-12-29_183012Z_v1.json. Solo fecha colisiona, con minutos aún se repite. Preferir segundos UTC y contador de sesión para repeticiones. El sistema decide el nombre definitivo. Sin ID ni nombre personal por defecto. Variante opcional con nombre NFC, conservar acentos y Unicode, retirar rutas, controles, caracteres reservados y puntos finales. Si vacío usar Personaje. Máximo propuesto 120 bytes UTF-8 sin cortar caracteres, reservando sufijo y extensión.

Crear Blob application/json y URL temporal, ofrecer enlace download tras gesto explícito, liberar URL al sustituir o cerrar tras consumo sin revocar al pulsar prematuramente. Comprobar capacidades al entrar. En macOS y Windows revisar Descargas o destino elegido. En iPhone y iPad usar Archivos y en Android el gestor de archivos. Si se abre vista previa, guardar desde el sistema o repetir desde navegador compatible. iCloud Drive y Google Drive solo por decisión manual externa. No usar Web Share como requisito, depende de soporte, tipo, contexto seguro y gesto. La aplicación no verifica la conservación física. Reabrir en vista previa sin confirmar sirve para comprobar legibilidad.

Referencias de compatibilidad MDN consultadas el 29/12/2026. [Selector](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/file), [lectura](https://developer.mozilla.org/en-US/docs/Web/API/Blob/arrayBuffer), [decodificación](https://developer.mozilla.org/en-US/docs/Web/API/TextDecoder/decode), [URL temporal](https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static), [liberación](https://developer.mozilla.org/en-US/docs/Web/API/URL/revokeObjectURL_static), [download](https://developer.mozilla.org/en-US/docs/Web/API/HTMLAnchorElement/download), [compartir](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share). La documentación no acredita dispositivos probados.

## V. Compatibilidad
En cada dimensión de AC y su inversa a 100 y 200 % verificar 44 × 44 CSS px, separación 8 px, texto 4,5:1 y controles y foco 3:1, sin desbordamiento horizontal ni recorte de nombres. Chrome automatizado comprueba geometría, accesibilidad estructural y flujos. Validación manual de Safari macOS/iOS/iPadOS, Chrome Android, Chrome y Edge Windows, Firefox escritorio, VoiceOver y TalkBack. Registrar versión, sistema, orientación, descarga, apertura desde gestor, cancelación, mismo archivo, suspensión y modo avión con página cargada. No prometer arranque sin red ni lectura de archivos no descargados.

## W. Arquitectura
```mermaid
flowchart TD
 UI[Panel React] --> C[Coordinador de intercambio]
 C --> S[Sesión y reserva]
 C --> V[Contrato y validación]
 V --> D[Modelo y validadores existentes]
 C --> F[Puerto de archivos]
 F --> B[Navegador]
 S --> P[Puerto de intercambio]
 P --> I[Adaptador IndexedDB V2]
```

```mermaid
sequenceDiagram
 participant U as Usuario
 participant C as Coordinador
 participant S as Sesión
 participant I as IndexedDB
 U->>C: Elegir archivo
 C->>C: Validar bytes y ficha
 C->>I: Inspeccionar sin escribir
 C-->>U: Mostrar avisos y efecto
 U->>C: Confirmar una vez
 C->>S: Reservar y drenar
 S->>I: Revalidar e insertar atómicamente
 alt Resultado confirmado
 I-->>S: Transacción completada
 S-->>U: Actualizar lista
 else Respuesta perdida
 C->>I: Consultar solo por ID previsto
 I-->>U: Estado observado
 end
```

Puerto específico con lectura de instantánea, inspección, alta con precondiciones y consulta por destino. Seguir patrón de TrashPort sin reutilizar comandos destructivos. No encadenar getById y save para garantizar contexto, ni usar createAndSelectSession porque cambia selección. Sin cambios en firmas públicas de CharacterRepository, migración física o lógica.

## X. Mapa de cambios futuros
Rutas bajo src salvo indicación. Cada archivo nombrado queda asociado a la responsabilidad y riesgo de su fila.

|Archivo|Tratamiento y dependencia|Riesgo|
|---|---|---|
|application/exchange/format.ts|Nuevo A, sobre y versiones del registro|Medio|
|application/exchange/codec.ts|Nuevo A, lectura estricta y serialización simétrica|Alto|
|application/exchange/compatibility.ts|Nuevo A, controles de coherencia y avisos|Alto|
|application/exchange/export.ts|Nuevo B, captura y comprobación|Medio|
|infrastructure/browser/files.ts|Nuevo B, archivo, bytes, URL y nombre|Medio|
|application/exchange/port.ts|Nuevo C, precondiciones y estados de resultado. Declarar lectura en B|Alto|
|application/exchange/coordinator.ts|Nuevo C, intención, confirmación y consulta|Alto|
|application/session.ts|Adaptar B/C, reserva y drain comunes|Alto|
|infrastructure/local/character-repository.ts|Adaptar B/C, lectura coherente y transacción de alta|Alto|
|app/App.tsx|Adaptar D, mantener coordinador en raíz|Alto|
|app/Selector.tsx|Adaptar D, entrada y foco|Alto|
|app/ExchangePanel.tsx y app/useExchange.ts|Nuevos D, presentación y ciclo de vida respectivamente|Medio|
|app/selector.css|Adaptar D, geometría sin alterar papelera|Medio|
|tests/exchange-format.test.mjs, exchange-export.test.mjs, exchange-session.test.mjs y exchange-production.test.mjs bajo tests|Nuevos A–D, una suite por bloque y fixtures sintéticos en tests/fixtures/exchange|Medio|
|docs/F03-T07-A.md, docs/F03-T07-B.md, docs/F03-T07-C.md, docs/F03-T07-D.md|Futuros, contrato, descarga, persistencia y evidencias|Bajo|

Proteger domain/uroboros, reducer, character-record.ts, character-repository.ts de aplicación, repository-errors.ts, validation/, indexeddb.ts, selection.ts, creation/, trash.ts, trash-coordinator.ts, TrashPanel.tsx, TrashConfirmation.tsx, useTrash.ts, pruebas actuales, lockfile y CI. Si hubiera que tocarlos, documentar necesidad y revisar alcance antes. No introducir dependencia nueva.

## Y. Errores y recuperación
Cada fila incorpora el estado y prueba de su código. Primera letra bloque, segunda código. Prueba individual obligatoria provocando la causa indicada, observar mensaje, acción y prohibiciones, capturar traza y antes/después. N sin iniciar, K cancelada y R rechazada parten de selección o preparación, sin alta, riesgo bajo salvo pendientes sin guardar. A transacción iniciada y abortada, verificar rollback completo. P bytes preparados sin descarga. L descarga iniciada sin prueba de conservación, riesgo alto de carecer de copia. I escritura enviada sin respuesta segura, riesgo alto de duplicación, prohibido repetir escritura. F error tras confirmación y C confirmada, una alta, prohibido reenviar. En todos los casos se prohíbe reemplazar o borrar datos. En P/L comprobar bytes y gestor de archivos. En I/F/C observar contador de commits y lectura independiente.

| ID | Bloque, estado y operación | Causa detectable | Mensaje | Acción y recuperación |
|---|---|---|---|---|
| ER07-01 | D N selector | API ausente | No puedes elegir archivos aquí | Usar navegador compatible |
| ER07-02 | D K selector | cancel nativo | Selección cancelada | Volver a elegir |
| ER07-03 | B R lectura | File ilegible | No se pudo leer | Descargar localmente |
| ER07-04 | A R tamaño | cero bytes | Archivo vacío | Elegir otro |
| ER07-05 | A R tamaño | supera presupuesto | Archivo demasiado grande | Usar copia individual |
| ER07-06 | A R codificación | UTF-8 fatal | Codificación no compatible | Solicitar original |
| ER07-07 | A R sintaxis | token incorrecto o truncado | JSON dañado | Recuperar copia previa |
| ER07-08 | A R sintaxis | clave repetida o peligrosa | Documento ambiguo | Elegir original |
| ER07-09 | A R formato | tipo ajeno | Tipo de copia no admitido | Elegir ficha o colección |
| ER07-10 | A R versión | versión sin lector | Versión incompatible | Conservar original |
| ER07-11 | A R estructura | ruta de campo inválida | Faltan datos o hay campos incompatibles | Mostrar ruta sin valor |
| ER07-12 | A R identidad | ID vacío o repetido en lote | Identidad inválida | Solicitar copia correcta |
| ER07-13 | A R referencias | ID interno ambiguo | Objetos incompatibles | Revisar origen |
| ER07-14 | A R valores | fecha, cantidad o revisión inválida | Datos incoherentes | Usar otra versión |
| ER07-15 | A R límites | profundidad o nodos excesivos | Estructura excesiva | Cancelar lectura |
| ER07-16 | B R exportar | guardado fallido | Hay cambios sin guardar | Reintentar guardado |
| ER07-17 | B R captura | revisión externa | La ficha ha cambiado | Actualizar vista |
| ER07-18 | B R serializar | diferencia al releer | No se pudo verificar la copia | Conservar ficha y diagnosticar |
| ER07-19 | B P descarga | enlace no disponible | Descarga no disponible | Cambiar navegador |
| ER07-20 | B L descarga | interrupción externa | Comprueba si se guardó el archivo | Repetir descarga |
| ER07-21 | C R importar | reserva ocupada | Termina la operación pendiente | Resolver intento |
| ER07-22 | C R duplicado | avisos nuevos | Han cambiado las coincidencias | Renovar consentimiento |
| ER07-23 | C R selección | origen distinto | La selección ha cambiado | Actualizar sin forzar selección |
| ER07-24 | C R identidad | generador ausente | No se pudo generar un ID seguro | Usar entorno compatible |
| ER07-25 | C A persistir | colisión destino | ID no disponible | Preparar otra copia |
| ER07-26 | C A persistir | cuota abortada | No hay espacio suficiente | Revisar espacio sin borrar fichas |
| ER07-27 | C A persistir | abort confirmado | No se añadió la copia | Volver a preparar |
| ER07-28 | C R integridad | marca local corrupta | Estado local incoherente | Detener y diagnosticar |
| ER07-29 | C I envío | respuesta perdida | Resultado desconocido | Consultar ID previsto |
| ER07-30 | C I recuperación | lectura fallida | No se pudo comprobar | Repetir solo consulta |
| ER07-31 | C I recuperación | destino retirado o distinto | No se puede atribuir el resultado | Revisar lista y papelera |
| ER07-32 | D F refresco | lista falla tras complete | Copia creada. Lista sin actualizar | Actualizar lista |
| ER07-33 | D K preparación | Escape antes de envío | Operación cancelada | Volver al selector |
| ER07-34 | D I suspensión | cierre durante envío | Revisa las fichas antes de repetir | Inspección manual |
| ER07-35 | D C alta | complete recibido | Copia importada | Abrir mediante selector |

## Z. Deuda heredada
- OBS-B01 impide reconocer A→B→A sin huella, comparar estado final sin prometer detección histórica. OBS-B02 impide probar autoría por observación. DC3-05 limita recuperación tras recarga. OBS-C1-02 y 03 impiden depender de duplicación de pestaña o sessionStorage.
- OBS-C2-02 mantiene salmos completos personalizados fuera del modelo. OBS-T06A-01 no obliga a migrar bases antiguas. OBS-C2-03, OBS-T06B-02 y OBS-T06C-02 mantienen seguimiento físico.
- Proteger OBS-C2-04 cantidades, OBS-C3-01 retirada, INC-T06B-01 revalidación en envío, INC-T06C-01 tabulación, INC-T06C-02 mensaje frente a estado persistido, INC-T06C-03 foco. OBS-ENV-01 aconseja registrar reposo, carga y versiones. El antecedente autoriza caffeinate temporal para aquella validación. No se recuperó literal íntegro de DT-ENV-01–03 ni se extiende esa autorización.

## AA. División de implementación
|PR propuesta|Objetivo y dependencia|Complejidad y riesgo|Evidencia de salida|
|---|---|---|---|
|A contrato|Tras aprobación, X-A y archivos de referencia|Alta, pérdida silenciosa|Oráculos independientes y límites verificados|
|B exportación|A integrada, X-B, puerto de lectura y reserva|Media-alta, revisión obsoleta|Descarga real y relectura|
|C importación|B integrada, X-C|Alta, carreras y duplicados|IndexedDB real, fallos y dos pestañas|
|D interfaz|C integrada, X-D|Alta, foco y compatibilidad|Producción, aceptación humana y regresión|
|E integral|Separada y sin inicio autorizado|Muy alta, pérdida de datos|Exige planificación y criterios propios|

Una PR simplifica coordinación pero concentra riesgos. Dos (núcleo y UI) reducen trámites con una revisión de persistencia aún grande. Cuatro permiten aislar regresiones. No publicar accesos incompletos. Cada bloque exige planificación y aprobación, implementación autorizada, pruebas, auditoría independiente por SHA, corrección y segunda revisión si procede, aceptación del propietario cuando haya interfaz, permiso expreso de fusión, merge commit, verificación posterior y cierre. Verificar nueva main antes de avanzar. Nunca reutilizar una aprobación de otro SHA.

## AB. Plan de pruebas
Base acumulativa de 442. Conservar suites existentes de reglas, reducer, validación, persistencia, selección, asistente, sesiones, atomicidad y papelera, en particular indexeddb, atomic-browser, trash-revalidation, trash-audit y trash-production. Nuevas pruebas con perfiles desechables, reloj controlado para fixtures y archivos sintéticos independientes del escritor. Incluir ejemplos mínimos, completos, extremos y mutaciones de un solo campo. Chrome real con IndexedDB y dos pestañas, descarga a carpeta aislada, leer archivo físico, importar en perfil limpio, reiniciar navegador y cotejar. Desconectar red tras carga. Diferenciar logs de CI, ejecución local y prueba táctil.

Esperar eventos visibles y complete/abort, controlar bloqueos de lectura y escritura, registrar focusin y ambas fases del clic, doble toque realista, navegación inmediata y lenta, StrictMode y build. Repetir escenarios de carrera localmente con registro de todos los intentos, nunca reintentar hasta verde. Separar suspensión de fallo funcional mediante marcas temporales. Guardar entorno, SHA, trazas, comparaciones y captura sin fichas reales. Ninguna prueba nueva ejecutada.
## AC. Matriz de aceptación
148 criterios propuestos, 139 bloqueantes B y 9 seguimientos S. Todos sin ejecutar. Solo aplican requisitos del alcance que se apruebe. Si se excluye colección, revisar sus filas antes de iniciar. Los ER remiten a Y incluyendo prohibiciones. Las pruebas de navegador son de integración automatizada salvo interrupción externa, que se simula y se verifica físicamente por separado. Previa y posterior son controles documentales distintos.

| ID | Requisito | Inicio | Acción | Esperado | Evidencia | Tipo | Clase | Bloque | Momento | Responsable |
|---|---|---|---|---|---|---|---|---|---|---|
| CA07-001 | Referencia | main disponible | contrastar SHA y CI | base trazable o detener diferencias | acta y enlace | pre | B | A | previo | Dirección |
| CA07-002 | Autorización | plan presentado | revisar decisiones | consta permiso por bloque y alcance | acta y enlace | pre | B | A | previo | Dirección |
| CA07-003 | Presupuesto | dependencias propuestas | revisar contratos | cero servicios nuevos | acta y enlace | pre | B | A | previo | Dirección |
| CA07-004 | Versión | sobre V1 | leer | selecciona lector V1 | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-005 | Individual | ejemplo I | decodificar | una ficha exacta | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-006 | Colección | ejemplo II | decodificar | dos fichas completas | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-007 | Cardinalidad | individual con dos | leer | rechazo | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-008 | Lote | última ficha inválida | leer | ninguna importable | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-009 | Opcionales | biografía ausente | ida y vuelta | sigue ausente | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-010 | Unicode | acentos y emoji | ida y vuelta | texto idéntico | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-011 | Precisión | importe decimal admitido | comparar | sin redondeo extra | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-012 | Duplicadas | claves equivalentes escapadas | analizar | rechazo antes de pérdida | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-013 | Prototipo | clave reservada anidada | leer | rechazo | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-014 | Desconocidos | campo adicional | leer | rechazo con ruta | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-015 | Antigua | versión 0 | leer | sin migración | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-016 | Futura | versión 2 | leer | sin degradar | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-017 | Esquema | schemaVersion 2 | leer | rechazo | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-018 | Fechas | 30 febrero | leer | rechazo | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-019 | Revisión | fraccionaria | leer | rechazo | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-020 | Equipado | superior al total | leer | rechazo | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-021 | Agotamiento | estado legítimo de reducer | releer | se conserva | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-022 | Armas | dos manos con ID ambiguo | validar | aviso bloqueante | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-023 | Inventario | IDs iguales en fichas distintas | leer | se conservan por ámbito | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-024 | Recursos | PV y PM parciales | comparar | actuales y máximos idénticos | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-025 | Combate | siete protecciones | comparar | todas idénticas | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-026 | Modificadores | todos presentes | comparar | mismos datos y estadísticas | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-027 | Capacidad manual | origen y requisitos | leer | se conserva con aviso | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-028 | Papelera | deletedAt informado | leer | rechazo en intercambio | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-029 | Integridad | objeto completo | ida y vuelta | oráculo R satisfecho | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-030 | Límites | umbral medido por dimensión | probar inferior igual y superior | simetría sin truncado | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-031 | Referencia | fixture histórico congelado | leer en versión actual | misma semántica | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-032 | Pendiente | edición activa | preparar | incluye último guardado | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-033 | En curso | escritura bloqueada | preparar | espera complete | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-034 | Inactiva | otra seleccionada | exportar objetivo | selección intacta | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-035 | Vacía | selección nula | elegir disponible | sin selección nueva | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-036 | Colección | dos disponibles y una eliminada | capturar | solo dos en un corte | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-037 | Lectores | dos pestañas | exportar simultáneamente | instantáneas coherentes | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-038 | Metadatos | sesión limpia | exportar | sin escritura | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-039 | Archivo | nombre con rutas | descargar | nombre seguro sin ID | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-040 | Repetición | dos solicitudes | descargar | mismos bytes verificables | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-041 | Recursos | URL existente | reemplazar preparación | liberación sin corte prematuro | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-042 | Relectura | descarga real | leer bytes | oráculo R | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-043 | Previsualizar | archivo válido | validar | cero escrituras atribuibles | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-044 | Libre | ID desconocido | importar | nuevo ID y revisión 1 | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-045 | Activa | ID seleccionado | importar | original intacto | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-046 | No activa | ID ocupado | importar | copia independiente | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-047 | Papelera | ID eliminado lógico | importar | papelera intacta | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-048 | Retirada | marca verdadera | importar | marca intacta | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-049 | Homónimo | nombre coincidente | confirmar aviso | nombre literal | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-050 | Historia | archivo anterior | confirmar | sin retroceso local | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-051 | Fechas | origen antiguo | importar | ambas fechas UTC del alta | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-052 | Repetición | mismo archivo | dos confirmaciones separadas | dos ID nuevos | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-053 | Nula | sin selección | importar | sigue nula | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-054 | Concurrencia | dos pestañas misma vista | confirmar | segunda revalida avisos | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-055 | Cambios | otra pestaña modifica revisión | confirmar | vista invalidada | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-056 | Creación | borrador abierto | intentar alta | sin pérdida ni escritura | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-057 | Papelera ocupada | reserva vigente | confirmar | sin segunda reserva | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-058 | Incierta | alta anterior pendiente | importar | bloqueo | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-059 | Obsolescencia | cambio de archivo | resolver lectura vieja | no sustituye la nueva | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-060 | Suspensión | resume durante envío | terminar | revalidar antes de editar | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-061 | Doble envío | dos eventos | confirmar | una sola alta | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-062 | Consulta | resultado incierto | doble consulta | ninguna escritura | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-063 | Confirmada | falla lectura posterior | actualizar | una sola alta | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-064 | Selección | activo distinto | importar | permanece activo | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-065 | Integridad | alta terminada | releer ambos registros | oráculo R y terceros intactos | antes/después IndexedDB | integración | B | C | implementación | QA |
| CA07-066 | Nativo | archivo cancelado | volver a elegir el mismo | nueva lectura | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-067 | Privacidad | archivo con HTML | mostrar | texto inerte sin transmisión | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-068 | Teclado | panel abierto | Tab y Mayús Tab | orden y foco contenido | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-069 | Escape | vista previa | cancelar | foco en origen | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-070 | Toque | apertura lenta | doble pulsación | sin alta accidental | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-071 | StrictMode | montaje doble | abrir panel | sin escrituras | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-072 | Sin red | app cargada | exportar e importar | flujo local completo | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-073 | Reinicio | perfil sintético | reabrir Chrome | copia persiste | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-074 | Panel vacío | cero fichas | abrir | solo importar disponible | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-075 | Resultado | alta confirmada | abrir copia | selección ordinaria | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-076 | Origen | borrador existente | volver al asistente | sin alteración | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-077 | Geometría | texto 200 % | medir contraste y foco | cumple V | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-078 | ER07-01 | API ausente | selector | No puedes elegir archivos aquí → Usar navegador compatible | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-079 | ER07-02 | cancel nativo | selector | Selección cancelada → Volver a elegir | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-080 | ER07-03 | File ilegible | lectura | No se pudo leer → Descargar localmente | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-081 | ER07-04 | cero bytes | tamaño | Archivo vacío → Elegir otro | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-082 | ER07-05 | supera presupuesto | tamaño | Archivo demasiado grande → Usar copia individual | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-083 | ER07-06 | UTF-8 fatal | codificación | Codificación no compatible → Solicitar original | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-084 | ER07-07 | token incorrecto o truncado | sintaxis | JSON dañado → Recuperar copia previa | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-085 | ER07-08 | clave repetida o peligrosa | sintaxis | Documento ambiguo → Elegir original | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-086 | ER07-09 | tipo ajeno | formato | Tipo de copia no admitido → Elegir ficha o colección | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-087 | ER07-10 | versión sin lector | versión | Versión incompatible → Conservar original | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-088 | ER07-11 | ruta de campo inválida | estructura | Faltan datos o hay campos incompatibles → Mostrar ruta sin valor | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-089 | ER07-12 | ID vacío o repetido en lote | identidad | Identidad inválida → Solicitar copia correcta | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-090 | ER07-13 | ID interno ambiguo | referencias | Objetos incompatibles → Revisar origen | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-091 | ER07-14 | fecha, cantidad o revisión inválida | valores | Datos incoherentes → Usar otra versión | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-092 | ER07-15 | profundidad o nodos excesivos | límites | Estructura excesiva → Cancelar lectura | fixture y aserción | unidad | B | A | implementación | Desarrollo |
| CA07-093 | ER07-16 | guardado fallido | exportar | Hay cambios sin guardar → Reintentar guardado | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-094 | ER07-17 | revisión externa | captura | La ficha ha cambiado → Actualizar vista | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-095 | ER07-18 | diferencia al releer | serializar | No se pudo verificar la copia → Conservar ficha y diagnosticar | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-096 | ER07-19 | enlace no disponible | descarga | Descarga no disponible → Cambiar navegador | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-097 | ER07-20 | interrupción externa | descarga | Comprueba si se guardó el archivo → Repetir descarga | traza Chrome y estado | navegador | B | B | implementación | QA |
| CA07-098 | ER07-21 | reserva ocupada | importar | Termina la operación pendiente → Resolver intento | traza Chrome y estado | navegador | B | C | implementación | QA |
| CA07-099 | ER07-22 | avisos nuevos | duplicado | Han cambiado las coincidencias → Renovar consentimiento | traza Chrome y estado | navegador | B | C | implementación | QA |
| CA07-100 | ER07-23 | origen distinto | selección | La selección ha cambiado → Actualizar sin forzar selección | traza Chrome y estado | navegador | B | C | implementación | QA |
| CA07-101 | ER07-24 | generador ausente | identidad | No se pudo generar un ID seguro → Usar entorno compatible | traza Chrome y estado | navegador | B | C | implementación | QA |
| CA07-102 | ER07-25 | colisión destino | persistir | ID no disponible → Preparar otra copia | traza Chrome y estado | navegador | B | C | implementación | QA |
| CA07-103 | ER07-26 | cuota abortada | persistir | No hay espacio suficiente → Revisar espacio sin borrar fichas | traza Chrome y estado | navegador | B | C | implementación | QA |
| CA07-104 | ER07-27 | abort confirmado | persistir | No se añadió la copia → Volver a preparar | traza Chrome y estado | navegador | B | C | implementación | QA |
| CA07-105 | ER07-28 | marca local corrupta | integridad | Estado local incoherente → Detener y diagnosticar | traza Chrome y estado | navegador | B | C | implementación | QA |
| CA07-106 | ER07-29 | respuesta perdida | envío | Resultado desconocido → Consultar ID previsto | traza Chrome y estado | navegador | B | C | implementación | QA |
| CA07-107 | ER07-30 | lectura fallida | recuperación | No se pudo comprobar → Repetir solo consulta | traza Chrome y estado | navegador | B | C | implementación | QA |
| CA07-108 | ER07-31 | destino retirado o distinto | recuperación | No se puede atribuir el resultado → Revisar lista y papelera | traza Chrome y estado | navegador | B | C | implementación | QA |
| CA07-109 | ER07-32 | lista falla tras complete | refresco | Copia creada. Lista sin actualizar → Actualizar lista | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-110 | ER07-33 | Escape antes de envío | preparación | Operación cancelada → Volver al selector | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-111 | ER07-34 | cierre durante envío | suspensión | Revisa las fichas antes de repetir → Inspección manual | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-112 | ER07-35 | complete recibido | alta | Copia importada → Abrir mediante selector | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-113 | Geometría | 320×568 | medir ambas orientaciones 100/200 % | cumple V | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-114 | Geometría | 375×667 | medir ambas orientaciones 100/200 % | cumple V | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-115 | Geometría | 390×844 | medir ambas orientaciones 100/200 % | cumple V | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-116 | Geometría | 430×932 | medir ambas orientaciones 100/200 % | cumple V | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-117 | Geometría | 768×1024 | medir ambas orientaciones 100/200 % | cumple V | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-118 | Geometría | 1024×768 | medir ambas orientaciones 100/200 % | cumple V | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-119 | Geometría | 1366×768 | medir ambas orientaciones 100/200 % | cumple V | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-120 | Geometría | 1920×1080 | medir ambas orientaciones 100/200 % | cumple V | traza Chrome y estado | navegador | B | D | implementación | QA |
| CA07-121 | Visual | producción aislada | revisar jerarquía y mensajes | aceptación explícita | aceptación registrada | propietario | B | D | antes de fusión | Sergio |
| CA07-122 | Funcional | dos homónimos | exportar y recuperar uno | identificación correcta | aceptación registrada | propietario | B | D | antes de fusión | Sergio |
| CA07-123 | Lector | panel y error | escuchar título y resultado | anuncio comprensible una vez | aceptación registrada | propietario | B | D | antes de fusión | Sergio |
| CA07-124 | Compatibilidad | PC → iPhone | recorrer V con archivo local | registrar resultado real y límites | vídeo o acta con versión | físico | S | D | seguimiento | QA y propietario |
| CA07-125 | Compatibilidad | iPhone → PC | recorrer V con archivo local | registrar resultado real y límites | vídeo o acta con versión | físico | S | D | seguimiento | QA y propietario |
| CA07-126 | Compatibilidad | Safari iPad | recorrer V con archivo local | registrar resultado real y límites | vídeo o acta con versión | físico | S | D | seguimiento | QA y propietario |
| CA07-127 | Compatibilidad | Chrome Android | recorrer V con archivo local | registrar resultado real y límites | vídeo o acta con versión | físico | S | D | seguimiento | QA y propietario |
| CA07-128 | Compatibilidad | Firefox escritorio | recorrer V con archivo local | registrar resultado real y límites | vídeo o acta con versión | físico | S | D | seguimiento | QA y propietario |
| CA07-129 | Compatibilidad | Edge Windows | recorrer V con archivo local | registrar resultado real y límites | vídeo o acta con versión | físico | S | D | seguimiento | QA y propietario |
| CA07-130 | Compatibilidad | Safari macOS | recorrer V con archivo local | registrar resultado real y límites | vídeo o acta con versión | físico | S | D | seguimiento | QA y propietario |
| CA07-131 | Compatibilidad | VoiceOver iOS | recorrer V con archivo local | registrar resultado real y límites | vídeo o acta con versión | físico | S | D | seguimiento | QA y propietario |
| CA07-132 | Compatibilidad | TalkBack Android | recorrer V con archivo local | registrar resultado real y límites | vídeo o acta con versión | físico | S | D | seguimiento | QA y propietario |
| CA07-133 | Regresión | SHA candidato | ejecutar CI y local | 442 originales más acumuladas sin fallos omisiones ni cancelaciones, lint TypeScript y build correctos | CI y dictamen o permiso por SHA | previa | B | A | antes de fusión | Auditor |
| CA07-134 | Auditoría | SHA definitivo | revisar evidencias y correcciones | dictamen independiente favorable | CI y dictamen o permiso por SHA | previa | B | A | antes de fusión | Auditor |
| CA07-135 | Permiso | dictamen disponible | contrastar SHA autorizado | consentimiento expreso | CI y dictamen o permiso por SHA | previa | B | A | antes de fusión | Sergio |
| CA07-136 | Integración | merge commit | verificar main y ejecución asociada | SHA y CI satisfactorios documentados | merge y log de main | posterior | B | A | tras fusión | Dirección |
| CA07-137 | Regresión | SHA candidato | ejecutar CI y local | 442 originales más acumuladas sin fallos omisiones ni cancelaciones, lint TypeScript y build correctos | CI y dictamen o permiso por SHA | previa | B | B | antes de fusión | Auditor |
| CA07-138 | Auditoría | SHA definitivo | revisar evidencias y correcciones | dictamen independiente favorable | CI y dictamen o permiso por SHA | previa | B | B | antes de fusión | Auditor |
| CA07-139 | Permiso | dictamen disponible | contrastar SHA autorizado | consentimiento expreso | CI y dictamen o permiso por SHA | previa | B | B | antes de fusión | Sergio |
| CA07-140 | Integración | merge commit | verificar main y ejecución asociada | SHA y CI satisfactorios documentados | merge y log de main | posterior | B | B | tras fusión | Dirección |
| CA07-141 | Regresión | SHA candidato | ejecutar CI y local | 442 originales más acumuladas sin fallos omisiones ni cancelaciones, lint TypeScript y build correctos | CI y dictamen o permiso por SHA | previa | B | C | antes de fusión | Auditor |
| CA07-142 | Auditoría | SHA definitivo | revisar evidencias y correcciones | dictamen independiente favorable | CI y dictamen o permiso por SHA | previa | B | C | antes de fusión | Auditor |
| CA07-143 | Permiso | dictamen disponible | contrastar SHA autorizado | consentimiento expreso | CI y dictamen o permiso por SHA | previa | B | C | antes de fusión | Sergio |
| CA07-144 | Integración | merge commit | verificar main y ejecución asociada | SHA y CI satisfactorios documentados | merge y log de main | posterior | B | C | tras fusión | Dirección |
| CA07-145 | Regresión | SHA candidato | ejecutar CI y local | 442 originales más acumuladas sin fallos omisiones ni cancelaciones, lint TypeScript y build correctos | CI y dictamen o permiso por SHA | previa | B | D | antes de fusión | Auditor |
| CA07-146 | Auditoría | SHA definitivo | revisar evidencias y correcciones | dictamen independiente favorable | CI y dictamen o permiso por SHA | previa | B | D | antes de fusión | Auditor |
| CA07-147 | Permiso | dictamen disponible | contrastar SHA autorizado | consentimiento expreso | CI y dictamen o permiso por SHA | previa | B | D | antes de fusión | Sergio |
| CA07-148 | Integración | merge commit | verificar main y ejecución asociada | SHA y CI satisfactorios documentados | merge y log de main | posterior | B | D | tras fusión | Dirección |

## AD. Riesgos principales
|Prioridad|Riesgo|Control y salida|
|---|---|---|
|1 crítica|Pérdida por sustitución o descarte de campos|Alta exclusiva, comparación R y bloqueo de formato desconocido|
|2 alta|Duplicar tras respuesta perdida|Congelar intento y consultar, revisión manual si se pierde memoria|
|3 alta|Creer que una descarga es un backup probado|Distinguir preparación, inicio y apertura real en otro perfil|
|Alta|Cuota, archivo enorme o bloqueo móvil|Medición previa, límites simétricos y rollback|
|Alta|Exponer biografía o nombres|Procesar localmente, nombre neutro y aviso de texto legible|
|Media|Regresión de sesión y foco|Reserva común, revalidación y trazas de eventos|

## AE. Decisiones pendientes
Tabla consolidada. Cada fila plantea el problema indicado. A es la recomendación razonada, B y C alternativas de comparación, no habilitan cambios contrarios a decisiones previas. Coste adicional de cada A 0 €/mes, trabajo técnico no presupuestado. No se requiere decisión normativa.

| ID | Problema | A propuesta | B | C | Impacto y aplazamiento |
|---|---|---|---|---|---|
| T07-F1 | Alcance | Individual y todos los disponibles, cubre cambio de equipo | Solo una, sencillo pero repetitivo | Selección múltiple, flexible con más estados | Más pruebas de lotes, aplazar impide copia conjunta |
| T07-F2 | Restauración | Selectiva de una en una, protege novedades | Masiva acumulativa, rápida pero duplica | Integral futura, exactitud con riesgo de pérdida | Aplazar integral preserva T02 y retrasa restauración total |
| T07-F3 | Papelera | Solo disponibles, evita rescate accidental | Exportar papelera aparte, más acceso pero confusión | Integrarla en lote, expone descartados | Sin decisión no fijar tipos ni retención del archivo |
| T07-I1 | Identidad | Siempre nueva, respeta historia desconocida | Conservar libre, trazable pero incierta | Modo especial integral, más complejo | Condiciona futura sincronización, bloquea alta |
| T07-I2 | Homónimos | Nombre literal e ID visible, fiel | Sufijo automático, distingue pero altera | Renombrar en flujo, más control y edición | Aplazar bloquea vista previa inequívoca |
| T07-X1 | Selección | Conservar incluso nula, menor efecto | Abrir automáticamente, cómodo pero cambia contexto | Elegir antes, exige segunda transacción o contrato | Afecta sesión y altas, bloquea C |
| T07-T1 | Fuente | Persistida tras drenaje, coherente | Memoria, rápida y provisional | Última guardada, posible omisión | Aplazar bloquea B, rescate separado |
| T07-A1 | Arquitectura | Puerto dedicado sobre V2, atomicidad | Ampliar repositorio, central pero mayor impacto | Guardar y seleccionar, reutiliza pero cambia ficha | Define límites de futuro adaptador, bloquea C |
| T07-J1 | Formato | Sobre V1 y lista de registros, lector común | Registro suelto, simple sin contexto | Dos formatos independientes, claros pero duplican | Define compatibilidad futura, bloquea A |
| T07-S1 | Validación | Claves estrictas y avisos manuales, evita pérdidas | Ignorar desconocidas, flexible pero pierde datos | Rechazar toda personalización, restringe fichas | Política de futuros campos, bloquea lector |
| T07-S2 | Límites | Medir y aplicar simetría, protege ida y vuelta | Tope fijo sin medir, rápido pero excluyente | Lectura incremental, escala con más complejidad | Sin calibración no liberar |
| T07-S3 | Integridad | Validar y releer, sin firma ni garantía de origen | Checksum, detecta más daños y complica formato | Firma, exige gestión de confianza fuera de alcance | Aplazar checksum deja cambios válidos indetectables |
| T07-R1 | Incertidumbre | Consulta por ID en memoria, evita reenvío | Recibo persistente, más trazabilidad y retención | Revisión manual exclusiva, sencilla y ambigua | Tras recarga queda límite de autoría, decidir antes de C |
| T07-V1 | Acceso | Panel único y atajo de ficha, menos saturación | Botones por tarjeta, visibles pero densos | Vista separada, más navegación | Define foco y geometría, bloquea D |
| T07-V2 | Nombre externo | Nombre neutro y UTC, privacidad | Nombre de ficha, reconocible y expuesto | ID parcial, distingue pero correlaciona | Aplazar impide cerrar descarga |
| T07-C1 | Compatibilidad | Selector y descarga nativos, cobertura amplia | Compartir opcional, cómodo pero desigual | API de sistema de archivos, más control y soporte menor | Condiciona móviles, bloquea B |
| T07-Q1 | Entrega | Cuatro PR, revisión acotada | Dos PR, menor trámite y riesgo agrupado | Una PR, integración directa y auditoría amplia | Condiciona revisión y secuencia antes de iniciar |
| T07-Q2 | Validación | Automática y humana bloqueantes, física de seguimiento | Toda física bloqueante, certeza y demora | Solo automática, rápida sin percepción real | Sin aceptación no declarar cobertura ni fusionar D |
| T07-E1 | Coste | APIs nativas y dependencias actuales, sin altas | Biblioteca gratuita, mantenimiento y aprobación previa | Servicio externo, excluido y coste desconocido | Mantener límite previo, cualquier gasto exige autorización |

## AF. Evaluación económica
Infraestructura nueva 0 €/mes, cuentas y conectores 0, dependencias de pago 0. Se presupone equipo, almacenamiento local y capacidad actual de CI disponibles. El esfuerzo, espacio del dispositivo y uso de minutos no se valoran como gratuitos ilimitados. No activar excesos de cuota ni compras. Si aparece coste, detener la parte afectada antes de asumirlo.

## AG. Recomendación definitiva
Primero demostrar ida y vuelta sin pérdidas, después garantizar una sola alta por consentimiento, finalmente validar el archivo en otro dispositivo. Para Bruma, exportada en revisión 4 y ya en revisión 9 en el ordenador, recuperar crea otra ficha en revisión 1. La revisión 9 sigue intacta. Si se retiró su ID, permanece retirado. Diferenciar siempre colección de disponibles y copia integral.

## AH. Propuesta de autorización futura
Texto opcional, sin efecto hasta que lo emita expresamente el propietario.

> Apruebo la planificación F03-T07 y la opción A de las 19 decisiones de AE, incluida la colección de disponibles y la recuperación individual. Autorizo exclusivamente implementar F03-T07.A en una rama y PR propias tras verificar main, el SHA de referencia y la CI. Mantener las 442 pruebas y las decisiones anteriores, sin gasto adicional. Los límites de tamaño quedan sujetos a medición y validación antes de consolidarlos. Entregar evidencias y SHA para auditoría independiente. No autorizo fusión, B–D, restauración integral, cambios normativos, datos reales ni cierre de fase.

**Estado** Planificación entregada para revisión. Sin autorización de desarrollo, fusión o cierre.

