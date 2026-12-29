# Componentes numéricos

[Guía completa](index.md) · API **0.5.0**

Usa componentes numéricos para datos de forma fija cuando su layout TypedArray encaje con tu carga. Siguen siendo componentes ECS ordinarios y se consultan con las mismas APIs de entidad. `numericComponent` almacena sus campos en columnas TypedArray indexadas por **Entity.id**. Es una modalidad de almacenamiento, no otra clase de entidad:

```ts
const Position = numericComponent({ x: F32, y: F32 });
const Counters = numericComponent({ ticks: U32, score: I32 });
```

| Campo del esquema | Tipo de columna | API checked                                                                    |
| ----------------- | --------------- | ------------------------------------------------------------------------------ |
| F32               | Float32Array    | Número finito; se redondea a float32 y se rechaza el desbordamiento a Infinity |
| F64               | Float64Array    | Número finito de doble precisión                                               |
| I32               | Int32Array      | Entero entre −2147483648 y 2147483647                                          |
| U32               | Uint32Array     | Entero entre 0 y 4294967295                                                    |

En TypeScript, las propiedades del record tienen tipo `number`. Los nombres de campo y los tipos de columna se infieren del esquema. El esquema debe contener al menos un campo y solo puede incluir campos numéricos, no arrays, objetos ni cadenas. Todos los campos empiezan en 0. Si se necesita otro valor inicial, usa `set`.

## Acceso como objeto sobre las columnas

```ts
// doc-check: numeric-objects
import { all, createWorld, F32, numericComponent } from '@forge-ecs/core';

const Position = numericComponent({ x: F32, y: F32 });
const Velocity = numericComponent({ x: F32, y: F32 });
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity);
ecs.initialize();

const ship = ecs.newEntity()
    .ensure(Position)
    .set(Velocity, { x: 10, y: 2 });
const dt = 0.5;

ecs.query(all(Position, Velocity))
    .forEachStableComponents((p, v) => {
        p.x += v.x * dt;
        p.y += v.y * dt;
    });

if (ship.read(Position).x !== 5) {
    throw Error('Vista numérica de objeto');
}

ecs.dispose();
```

`ref` y los callbacks `forEachComponents`/`forEachStableComponents` reciben objetos de acceso: sus getter y setter leen y escriben celdas de las columnas. La vista se crea de forma diferida en el primer acceso y se reutiliza durante el ciclo de vida del componente. El crecimiento de los arrays de respaldo no invalida una vista vigente. `delete`, `set`, `reset` y `dispose` invalidan la vista numérica anterior: el siguiente getter/setter lanza un error y reutilizar el ID no la vuelve a activar.

`set` checked valida todo el record, incluidos los campos y sus rangos, antes de escribirlo. Un registro no válido no debe modificar parcialmente la fila. El setter `p.x = ...` valida solo el campo indicado; no convierte varias asignaciones sucesivas en una transacción.

`onDelete` numérico recibe un snapshot independiente y plano de los números que se eliminan: la vista anterior de `ref` ya se ha invalidado. Así, el hook puede leer los valores sin usar una vista stale. No modifiques ECS cambiando ese snapshot. `onAdd` trabaja con datos en preparación antes de instalarlos en el almacenamiento; el resultado debe seguir cumpliendo el esquema numérico.

`ensure`, cuando no hay hooks, puede crear una fila de ceros sin materializar una vista de objeto. `add` devuelve la vista y por eso puede tener un coste notablemente mayor. No supongas que el acceso numérico como objeto es gratuito: cada lectura de campo realiza accesos getter/setter y comprueba el ciclo de vida y el rango.

## Columnas directas

```ts
// doc-check: numeric-columns
import { all, createWorld, F32, numericComponent } from '@forge-ecs/core';

const Position = numericComponent({ x: F32, y: F32 });
const Velocity = numericComponent({ x: F32, y: F32 });
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity);
ecs.initialize();

const ship = ecs.newEntity()
    .ensure(Position)
    .set(Velocity, { x: 10, y: 2 });
const dt = 0.5;

ecs.query(all(Position, Velocity))
    .forEachColumns((ids, p, v) => {
        const x = p.x;
        const y = p.y;
        const vx = v.x;
        const vy = v.y;

        for (const id of ids) {
            x[id] = x[id] + vx[id] * dt;
            y[id] = y[id] + vy[id] * dt;
        }
    });

if (ship.read(Position).x !== 5) {
    throw Error('Columnas numéricas');
}

ecs.dispose();
```

Con `noUncheckedIndexedAccess`, el ID que coincide queda asociado a sus columnas mediante los tipos `QueryEntityIds`/`ColumnIndex` y `QueryNumericColumns`. Dentro de `for...of`, `x[id]` tiene tipo `number` sin `!`: la selección y la capacidad de las columnas elegidas se mantienen estables durante el callback. Esto solo afecta a los tipos; no añade wrappers, comprobaciones ni conversiones numéricas en runtime.

Guarda el resultado de `const x = p.x` para conservar esa relación. Si se amplía explícitamente a `Float32Array`, se crea un `subarray` o se usa un índice numérico arbitrario, la lectura vuelve a tener el tipo comprobado normal `number | undefined`. También podría no existir `ids[i]` para un índice arbitrario `i`; usa una comprobación o recorre con `for...of`.

Para un handler declarado por separado, puedes conservar el scope genérico:

```ts
import type { QueryEntityIds, QueryNumericColumns } from '@forge-ecs/core';

function move<Scope>(
    ids: QueryEntityIds<Scope>,
    p: QueryNumericColumns<typeof position.numeric, Scope>,
    v: QueryNumericColumns<typeof velocity.numeric, Scope>,
): void {
    for (const id of ids) {
        p.x[id] += v.x[id] * dt;
    }
}
// ecs.query(all(position, velocity)).forEachColumns(move);
```

El scope y la marca phantom no son un identificador de runtime ni un borrow checker. No mezcles IDs o columnas de callbacks distintos ni los guardes para otro frame: TypeScript no comprueba por completo el ciclo de vida ni ciertos accesos indexados genéricos. Se aplica el contrato de buffers prestados descrito a continuación.

Las columnas pueden ser más grandes que la lista coincidente y contener slots de otras entidades o entidades eliminadas. Recorre **ids**, no `0 .. p.x.length`. Solo se permite escribir en las filas de las entidades seleccionadas, conforme a tus filtros y reglas del juego.

`forEachColumns` invoca el callback una vez por recorrido, incluso cuando la lista coincidente está vacía. Los demás modos lo invocan una vez por cada entidad coincidente.

**Los IDs y los arrays solo se prestan hasta que retorna el callback.** No los guardes en state, closures, promesas ni para el frame siguiente. Tras cambios estructurales o un crecimiento, los arrays de respaldo pueden sustituirse. No transfieras, separes o redimensiones los buffers de respaldo ni modifiques `ids` mediante una conversión de tipo. `EntityIds` es readonly durante la compilación, pero no es una frontera de seguridad en runtime.

Escribir en un TypedArray raw sigue la semántica normal de JavaScript: I32 puede truncar fracciones y envolver desbordamientos, mientras que F32 puede producir Infinity/NaN. Así se omiten deliberadamente las comprobaciones del setter numérico. El kernel debe garantizar un resultado numérico válido. Más adelante, al guardar, estos datos no válidos podrían rechazarse.

## Contrato de descriptor y vista de objeto

| API                    | Firma                                                           | Uso y límites                                                                            |
| ---------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `numericComponent`     | `numericComponent(schema, options?): NumericDef<typeof schema>` | Crea un descriptor component normal con un esquema fijo no vacío de columnas             |
| `entity.ensure`        | `entity.ensure(def): Entity`                                    | Añade una fila de ceros si aún no existe el componente                                   |
| `entity.set`           | `entity.set(def, record): Entity`                               | Comprueba claves y números antes de escribir y sustituye el ciclo de vida del componente |
| `entity.ref`           | `entity.ref(def): NumericRecord<S>`                             | Devuelve la vista de objeto mutable y estable de este ciclo de vida                      |
| `def.numeric`          | `NumericSchema`                                                 | Esquema readonly del tipo y orden de las columnas typed                                  |
| `NumericSlots.columns` | `NumericColumns<S>`                                             | Arrays de bajo nivel; escribirlos omite el setter checked                                |

El esquema se copia y se congela al crear el descriptor. Se admiten `F32`, `F64`, `I32` y `U32`, y los valores deben ser finitos. Para enteros con o sin signo se comprueban la integralidad y el rango. F32 se normaliza mediante redondeo float32. Si falla una comprobación, la fila entera conserva sus valores anteriores. La vista de objeto normal mantiene una referencia al ciclo de vida y queda stale tras la eliminación o sustitución. Protege la API de objetos, pero las columnas directas permiten escrituras unchecked y exigen respetar por separado el contrato de ciclo de vida.

---

[← Componentes ordinarios](06-components.md) · [Índice](index.md) · [Consultas y modos de iteración →](08-queries.md)
