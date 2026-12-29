# Consultas y modos de iteración

[Guía completa](index.md) · API **0.4.0**

Las consultas seleccionan entidades según los datos y tags que necesita la operación. Úsalas dentro de sistemas en vez de recorrer manualmente todas las entidades y elige el modo de iteración según necesites valores, entities o estabilidad estructural. Los ejemplos comparan filtros, recorridos y guards de mutación.

```ts
const moving = ecs.query(all(position, velocity), none(dead));
```

Los filtros raíz de Query se combinan con AND lógico. `all` exige todos los tipos indicados, `none` excluye cualquiera de ellos y `any` exige al menos uno. Se admiten components, tags, Multi y relations. Una Query sin condiciones selecciona todas las entities vivas. Todavía no se implementa el seguimiento de componentes Added/Changed/Mut.

## Operadores lógicos

```ts
// doc-check: logical-queries
import { all, any, and, or, not, component, createWorld, tag } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});
const Melee = tag();
const Ranged = tag();
const Dead = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .tag(Melee)
    .tag(Ranged)
    .tag(Dead);
ecs.initialize();

const fighter = ecs.newEntity([Position, { x: 1 }])
    .setTag(Melee)
    .setTag(Ranged);
const query = ecs.query(and(all(Position), any(Melee, Ranged)), not(all(Dead)));

query.forEachComponents((position) => {
    position.x++;
});

if (query.count() !== 1 || fighter.read(Position).x !== 2) {
    throw Error('Sin duplicados y con coincidencias');
}

const either = ecs.query(or(all(Melee), all(Ranged)));

if (
    either.first() !== fighter ||
    either.one() !== fighter ||
    !either.contains(fighter.gid)
) {
    throw Error('Terminales');
}

fighter.setTag(Dead);

if (query.any()) {
    throw Error('Invalidación');
}

ecs.dispose();
```

| Filtro                       | Significado                                                           |
| ---------------------------- | --------------------------------------------------------------------- |
| `all(A, B)`                  | Están presentes A y B                                                 |
| `none(A, B)`                 | No está presente ninguno                                              |
| `any(A, B)`                  | Está presente A o B, o ambos                                          |
| `and(filter1, filter2, ...)` | Se cumplen todas las condiciones anidadas                             |
| `or(filter1, filter2, ...)`  | Se cumple al menos una condición; cada entity se procesa una sola vez |
| `not(filter)`                | La condición es falsa para una entity viva                            |

`all`, `none` y `and` vacíos son verdaderos; `any` y `or` vacíos son falsos. `not` se aplica respecto a las entities vivas, no a los slots sin usar. El anidamiento se expresa con funciones explícitas, sin un conjunto fijo de overloads según el número de filtros.

## Matriz de API

| Método de Query           | Callback                                 | Almacenamiento                    | Cambios estructurales           |
| ------------------------- | ---------------------------------------- | --------------------------------- | ------------------------------- |
| `forEach`                 | `(entity) => void`                       | Object y numeric                  | Semántica de snapshot           |
| `forEachComponents`       | `(p, v, ...) => void`                    | Object, numeric y selección mixta | Semántica de snapshot           |
| `forEachStable`           | `(entity) => void`                       | Object y numeric                  | Prohibidos durante el recorrido |
| `forEachStableComponents` | `(p, v, ...) => void`                    | Object, numeric y selección mixta | Prohibidos durante el recorrido |
| `forEachColumns`          | `(ids, pColumns, vColumns, ...) => void` | Solo componentes numéricos        | Prohibidos durante el callback  |

Usa `forEach` o `forEachStable` cuando el handler necesite una entity/gid u otros métodos. Las variantes Components son cómodas para procesar datos sin repetir `ref`. Columns elimina el callback por entidad y los objetos de acceso del bucle interno.

```ts
moving.forEach((entity) => {
    entity.ref(position).x += entity.read(velocity).x * dt;
});
moving.forEachComponents((p, v) => {
    p.x += v.x * dt;
});
moving.forEachStable((entity) => {
    entity.ref(position).x += entity.read(velocity).x * dt;
});
moving.forEachStableComponents((p, v) => {
    p.x += v.x * dt;
});
```

## Orden de los argumentos del callback

Los argumentos Components/Columns corresponden a los **component descriptors garantizados por los `all` raíz y los `all` dentro de `and`**, en el orden declarado. Tags/Multi/relations solo filtran. `any`, `or`, `not` y los filtros de grafo no agregan parámetros de datos, aunque haya un `all` dentro de una rama: ese componente podría faltar.

```ts
ecs.query(all(active, position), all(velocity), none(dead))
    .forEachComponents((p, v) => {
        /* p es position, v es velocity */
    });
```

Si no hay componentes `all`, el callback Components recibe 0 argumentos. `forEachColumns` requiere al menos un componente numérico y no admite componentes object en `all`; sí permite tags/Multi/relations como filtros. No ensanches los tipos de descriptors a una colección sin tipo si quieres conservar la inferencia exacta del tuple.

`query(or(all(P), all(V)))` no pasa `p`/`v` como argumentos obligatorios. Usa un callback Entity con `tryGet` o saca el `all(P)` obligatorio al nivel exterior: `query(all(P), or(all(V), all(A)))` pasará solo `p`. Incluso un mismo `all(P)` en las dos ramas `or` no se infiere automáticamente como garantizado; para que la API sea clara, decláralo fuera de `or`.

## Semántica snapshot de forEach y forEachComponents

Al inicio del recorrido se fija la lista de candidatos. Las entidades creadas dentro del callback o que pasen a cumplir el filtro por una modificación solo se incorporan al recorrido siguiente. Se omiten las eliminadas o las que dejan de coincidir. Un wrapper nuevo en un ID reutilizado no sustituye al candidato anterior.

Si se aplica `set` a un candidato futuro, `forEachComponents` le pasa el valor actual, no una referencia cacheada eliminada. Una Query anidada, incluso la misma instancia, obtiene su propio cursor y no sobrescribe el snapshot del recorrido exterior.

Las mutaciones no se revierten si el callback lanza una excepción. En `forEachComponents`, no sigas usando el `p` que recibiste si dentro del mismo callback has eliminado o sustituido su componente mediante otro acceso a la entidad.

## Contrato stable

El bloqueo de operaciones estructurales se aplica a **todo el mundo**, incluidas las llamadas desde consultas anidadas y hooks. No se puede crear o eliminar una entity, añadir/asegurar/sustituir/eliminar componentes, cambiar tags/relations ni crear un contenedor Multi nuevo. La operación se rechaza antes de los hooks del ciclo de vida del componente; incluso volver a añadir un componente existente está prohibido.

Se pueden modificar los campos de los valores, leer datos, enviar eventos y usar recursos y state. Un contenedor Multi ya recibido tiene su propia API de registros; eso no autoriza a cambiar la composición de una entity. Para un pipeline predecible, acumula y aplica comandos en sistemas separados.

El bloqueo se libera en `finally`, incluso si el callback falla. Un `forEach` anidado normal no relaja el guard stable exterior. No guardes el callback para ejecutarlo de forma asíncrona: la API está pensada para recorridos síncronos.

## Caching

Las consultas iguales comparten un prepared binding. Entre cambios estructurales se reutilizan las entities/IDs coincidentes y, cuando corresponde, las referencias a componentes. La operación `p.x += ...` no invalida la caché; `newEntity`, `destroy`, cambios de presencia, sustituciones con `set`, `reset` y `load` sí la invalidan.

El primer recorrido después de un cambio incluye la construcción de la caché. Los siguientes recorridos steady-state son más baratos. No extrapoles el coste de un microbenchmark ya calentado a un frame con creación y destrucción sin medir también la reconstrucción. Puedes guardar una Query al registrar el sistema; evita crear miles de filtros únicos sin necesidad.

## where, búsquedas y operaciones batch de Query

`where` no forma parte de la caché de membership: los campos se vuelven a comprobar en cada recorrido y llamada terminal. Varios `where` consecutivos se combinan con AND y cortocircuito. El predicado debe ser síncrono, devolver boolean y no tener efectos secundarios. Mientras se evalúa, se bloquean las llamadas estructurales incluso en un `forEach` normal. La biblioteca no congela las escrituras en campos, así que la aplicación debe mantener puro el predicado.

```ts
// doc-check: where-and-terminals
import { all, createWorld, I32, numericComponent } from '@forge-ecs/core';

const Energy = numericComponent({ value: I32 });
const ecs = createWorld();

ecs.types.component(Energy);
ecs.initialize();

const values = ecs.newEntities(4, (entity, index) => {
    return entity.set(Energy, { value: index });
});
const query = ecs.query(all(Energy))
    .where((entity) => {
        return entity.read(Energy).value >= 2;
    });

if (query.count() !== 2 || query.one() !== undefined) {
    throw Error('Count/One');
}

query.forEachColumns((ids, energy) => {
    for (const id of ids) {
        energy.value[id] = 0;
    }
});

if (query.any()) {
    throw Error('Where debe observar los valores modificados');
}

values[0]!.ref(Energy).value = 10;

if (query.first() !== values[0] || query.one() !== values[0]) {
    throw Error('Predicado actualizado');
}

ecs.dispose();
```

| Método                            | Comportamiento                                                                          |
| --------------------------------- | --------------------------------------------------------------------------------------- |
| `count()` / `entitiesCount()`     | Cuenta las entities coincidentes; sin `where`, usa la caché actual                      |
| `any()`                           | Indica si existe al menos una; termina pronto                                           |
| `first()`                         | Devuelve la primera entity o `undefined`                                                |
| `one()`                           | Devuelve una entity solo si hay exactamente un resultado; si no, `undefined`            |
| `contains(Entity/gid)`            | Comprueba los filtros vigentes; obsoleta del mismo mundo = false, de otro mundo = error |
| `toArray()` / `entities()`        | Copia el array de wrappers; un foreach manual no vuelve a comprobar el ciclo de vida    |
| `add(P, V)`                       | Ejecuta `ensure` en cada entity coincidente                                             |
| `set(P, value)`                   | Crea una copia por descriptor para cada entity                                          |
| `delete(P, tag, Multi, relation)` | Limpia todos los tipos/candidatos seleccionados y agrupa los errores de hooks           |
| `setTag(tag, ...)`                | Establece tags                                                                          |
| `clone(...types)`                 | Clona un snapshot inicial; los clones nuevos no se añaden a ese batch                   |
| `destroy()`                       | Elimina el snapshot de entities coincidentes                                            |

`add`/`set`/`delete`/`setTag` devuelven el número de entities procesadas, no la cantidad de campos o componentes cambiados. `clone` devuelve un array de entities nuevas y `destroy`, la cantidad de entidades eliminadas del conjunto elegido. `add`/`set` pueden detenerse cuando falla un hook y dejar un resultado parcial; no hay rollback automático de todas las entities anteriores. Si falla el propio `where`, se interrumpe el recorrido. Las mutaciones batch no pueden ejecutarse dentro de `stable`/`columns`, aunque no haya resultados.

`where` con `forEachColumns` crea una lista nueva de IDs coincidentes en cada recorrido. Conserva los tipos de columnas, pero añade el coste del predicado y la selección, por lo que no equivale al kernel puro de columnas del benchmark. Para recorrer manualmente y mutar con seguridad, suele ser preferible `forEach` a iterar sobre un `toArray` anterior.

## Iteradores

`query.iterate()` y `[Symbol.iterator]()` crean un snapshot de forma diferida en el primer `next()`. Las entities creadas o reaparecidas después de ese momento no se incluyen en el recorrido actual. Antes de cada `yield` se vuelve a comprobar la composición vigente y `where`; los valores de componentes se leen justo antes de devolverlos.

`for (const entity of query)` produce `Entity`. `query.iterateComponents()` produce un tuple readonly independiente `[Entity, ...mandatory component values]` por entidad. `forEachEntityComponents((entity, position, velocity) => {})` y `forEachStableEntityComponents` invocan el callback de forma síncrona y pasan esos mismos valores como argumentos separados.

Entre los `yield` del iterador no hay un structural guard. Las referencias a componentes tienen el mismo ciclo de vida que las referencias de un `forEachComponents` normal. `reset` y `load` invalidan un iterador iniciado. Tras `dispose`, el siguiente `next()` lanza un error. Salir antes con `break` no deja un guard activo. El iterador es cómodo para leer secuencialmente, pero crea objetos de iteración y tuples; por eso no tiene una medición de rendimiento independiente.

```ts
// doc-check: iterators-full
import { all, component, createWorld } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});
const Velocity = component(() => {
    return { x: 0 };
});
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity);
ecs.initialize();

const entity = ecs.newEntity();

entity.set(Position, { x: 0 });
entity.set(Velocity, { x: 1 });

const query = ecs.query(all(Position, Velocity));

for (const current of query) {
    current.ref(Position).x += current.read(Velocity).x;
}

for (const [current, p, v] of query.iterateComponents()) {
    p.x += v.x;
}

query.forEachEntityComponents((current, p, v) => {
    p.x += v.x;
});

ecs.dispose();
```

---

## Firmas de recorrido y selección de modo

| Llamada                                         | Callback / resultado                             | Úsala cuando                                                                                   |
| ----------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `query.forEach(callback)`                       | `(entity: Entity) => void`                       | Se necesitan gid, métodos de Entity o comprobaciones combinadas                                |
| `query.forEachComponents(callback)`             | `(...values: T[]) => void`                       | Solo se necesitan valores de componentes garantizados y un recorrido snapshot normal           |
| `query.forEachEntityComponents(callback)`       | `(entity, ...values) => void`                    | Entity y valores deben estar disponibles en el mismo callback                                  |
| `query.forEachStableEntityComponents(callback)` | `(entity, ...values) => void`                    | Se deben prohibir los cambios estructurales de todo el mundo                                   |
| `query.forEachColumns(callback)`                | `(ids, ...columns) => void`                      | Todos los componentes obligatorios elegidos son numéricos y el kernel recorre IDs coincidentes |
| `query.iterate()`                               | `IterableIterator<Entity>`                       | Se necesita lectura paso a paso con snapshot diferido al primer `next()`                       |
| `query.iterateComponents()`                     | `IterableIterator<readonly [Entity, ...values]>` | Se necesitan iteración, un tuple nuevo y los valores obligatorios                              |
| `query.where(predicate)`                        | `Query<T>`                                       | Se necesita una consulta nueva que revise datos vigentes en cada recorrido                     |
| `query.first()` / `one()`                       | `Entity \| undefined`                            | Se necesita el primer resultado o el único resultado, respectivamente                          |

`where` no cambia los predicados de presencia iniciales ni entra en la caché de membership. El predicado se vuelve a ejecutar para cada candidato vigente. Por eso, modificar campos puede afectar al recorrido siguiente con la misma Query. El predicado es síncrono y se ejecuta bajo protección estructural, pero la biblioteca no impide modificar campos de objetos dentro de él. Mantenlo puro para que el resultado no dependa del orden de recorrido.

El iterador fija candidatos en el primer `next()`, no al llamar a `iterate()`. El structural guard no se mantiene entre llamadas a `next()`, así que el consumidor puede modificar el mundo, aunque `reset`/`load` reinician la generación de iteración. No conserves referencias a componentes más allá del ciclo de vida correspondiente. Los recorridos por callback son síncronos y no admiten callbacks async.

[← Componentes numéricos](07-numeric-components.md) · [Índice](index.md) · [Etiquetas →](09-tags.md)
