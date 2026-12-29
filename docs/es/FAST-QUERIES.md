# Consultas rápidas y componentes numéricos

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

API **0.4.0**. Resultados, metodología y recomendaciones actuales: [benchmarks y elección de API](24-benchmarks.md).

Los nuevos modos amplían el `Query.forEach` normal. Los tipos se infieren desde los descriptors; el código del juego no necesita búsquedas por cadenas, `any` ni conversiones de tipos obligatorias.

## Elegir un modo

| API                                      | Datos del callback                           | Cambios estructurales durante el callback                                     |
| ---------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------- |
| `forEach(entity => ...)`                 | Entity, `ref`/`read` normales                | Permitidos con contrato de snapshot                                           |
| `forEachComponents((p, v) => ...)`       | Componentes de `all` en orden de declaración | Permitidos; las refs entregadas son válidas hasta que cambie su ciclo de vida |
| `forEachStable(entity => ...)`           | Entity, `ref`/`read` normales                | Prohibidos                                                                    |
| `forEachStableComponents((p, v) => ...)` | Componentes directos                         | Prohibidos                                                                    |
| `forEachColumns((ids, p, v) => ...)`     | IDs coincidentes y columnas TypedArray       | Prohibidos; solo se admiten componentes numéricos                             |

Los callbacks son síncronos. En modos stable/column, modifica los campos de los componentes directamente durante el recorrido; ejecuta `add`/`ensure`/`set`/`delete`/`destroy`, cambios de tags, creación de presencia Multi y links en otro sistema o después de terminar el recorrido. Incluso añadir un componente ya existente cuenta como llamada estructural prohibida. Los errores liberan el guard mediante `finally`, por lo que las operaciones normales posteriores vuelven a permitirse. events, state y resources no cambian la composición de una entity y pueden usarse dentro de un recorrido stable.

## Componentes sin repetir ref

```ts
const Position = component(() => {
    return { x: 0, y: 0 };
});
const Velocity = component(() => {
    return { x: 0, y: 0 };
});
const Dead = tag();

ecs.query(all(Position, Velocity), none(Dead))
    .forEachComponents((position, velocity) => {
        position.x += velocity.x * dt;
        position.y += velocity.y * dt;
    });
```

Los parámetros contienen solo los components garantizados por los `all` raíz y los `all` dentro de `and`. El orden de varios `all` se conserva. `any`/`or`/`not`, filtros de grafo, tags/Multi/relations no añaden parámetros de datos. Para obtener `p` con una condición `or`, usa `query(all(P), or(...))` en vez de ocultar `all(P)` dentro de una rama opcional.

`forEach`/`forEachComponents` normales fijan los candidatos al principio del recorrido. No incorporan entidades nuevas ni entidades que pasen a coincidir durante el recorrido; omiten las eliminadas, recicladas o que dejen de cumplir los filtros. Si se aplica `set` a un componente de un candidato futuro, el siguiente callback recibe su nuevo valor. Un recorrido anidado de la misma Query obtiene la composición vigente y no sobrescribe el snapshot exterior.

Las refs de componente que se pasan al callback representan datos al entrar en este. Tras `set`/`delete`/`destroy`, no uses refs anteriores: un objeto ordinario puede quedar desconectado y una vista ref numérica rechaza el acceso stale. Si necesitas garantizar un ciclo de vida invariable de componentes durante el callback, usa `forEachStableComponents`.

## Almacenamiento numérico y columnas directas

```ts
const Position = numericComponent({ x: F32, y: F32 });
const Velocity = numericComponent({ x: F32, y: F32 });

ecs.types.component(Position)
    .component(Velocity);

const entity = ecs.newEntity()
    .set(Position, { x: 10, y: 20 })
    .set(Velocity, { x: 1, y: 0 });

ecs.query(all(Position, Velocity))
    .forEachColumns((ids, position, velocity) => {
        for (const id of ids) {
            position.x[id] = position.x[id] + velocity.x[id] * dt;
            position.y[id] = position.y[id] + velocity.y[id] * dt;
        }
    });
```

F32/F64/I32/U32 determinan la representación real: Float32Array, Float64Array, Int32Array o Uint32Array. Las propiedades del record tienen tipo TypeScript `number`; los nombres y los tipos físicos de las columnas se infieren del esquema. No se añaden wrappers de runtime ni comprobaciones por elemento.

Un número arbitrario, `entity.id` o `id+1` no tiene esa garantía: la lectura por ese índice mantiene el tipo `number | undefined`. Si amplías explícitamente `const x: Float32Array = position.x`, se pierde la garantía; conserva la inferencia con `const x = position.x`. El resultado de `subarray` también es un array ordinario con otro sistema de índices. Acceder a `ids[i]` con un `i` numérico ordinario requiere comprobar que existe; `for-of` entrega directamente un ID confirmado.

Esto no es un sistema completo de borrow/region. No mezcles IDs y columnas de callbacks distintos ni los guardes para otro frame; TypeScript no demuestra el ciclo de vida ni detecta todos los accesos indexados genéricos. Estas restricciones siguen siendo parte del contrato del usuario, como ocurre con los buffers raw.

`Entity.ref`/`read`/`set` ordinarios también funcionan con componentes numéricos. La ref-view se crea de forma diferida y accede a los buffers vigentes después de que crezcan. Tras eliminarlo y añadirlo otra vez, la vista antigua queda stale. `entity.ensure(position)` añade los ceros por defecto sin crear obligatoriamente una ref-view y devuelve la misma Entity para encadenar llamadas.

Los IDs tienen una interfaz readonly sin `set`/`fill`; no los modifiques desde JavaScript ni eludiendo los tipos. IDs y columnas son buffers borrowed solo durante el callback: no los guardes para el frame siguiente ni los uses después de `await`, cambios estructurales, `reset`/`load` o `dispose`. Al crecer el almacenamiento, el TypedArray puede sustituirse. Para una referencia duradera, usa EntityGID y resuélvelo más tarde.

Las escrituras raw en columnas siguen la semántica TypedArray normal: I32/U32 pueden convertir valores y F32 los redondea. Evitan la validación numérica de `ref`/`set`; el sistema debe garantizar que los valores estén dentro del rango y que no haya NaN/Infinity. Este modo sirve para procesamiento numérico verificado, no para objetos anidados arbitrarios.

## Qué se conserva

En 0.4.0, los filtros `all`/`none`/`any` y `and`/`or`/`not` se pueden anidar libremente; `or` no duplica entities. `where(predicate)` evalúa campos vigentes en cada recorrido, no forma parte de membership cache y prohíbe llamadas estructurales durante el predicado. `count`/`any`/`first`/`one`/`contains` y `toArray`/`entities` siguen el mismo contrato; `where` con columns también construye IDs coincidentes en cada recorrido.

`relatedTo`/`relatedFrom` seleccionan vecinos directos de un gid fijo; `reachableTo`/`reachableFrom` seleccionan alcance transitivo. `withTarget`/`withSource` comprueban filtros de vecinos. Cambiar el destino de una relation existente invalida la caché. Los filtros con endpoint no se vuelven a vincular a un ciclo de vida nuevo después de `load`/`destroy`: créalos de nuevo con el gid vigente.

`Query.add`/`set`/`delete`/`setTag`/`clone`/`destroy` son operaciones estructurales batch. Usan un starting snapshot y están prohibidas dentro de stable/columns, incluso si el resultado está vacío. Todos los detalles de copia y BFS están en la [guía completa](index.md).

Todos los modos usan el mismo mundo, descriptors, hooks, generaciones y formato snapshot. Los componentes numéricos se guardan mediante un codec typed; las queries normal/stable se pueden reutilizar después de `reset`/`load`. La caché compartida de Query se invalida con cambios de ciclo de vida/composición, y los snapshots previos no cambian al reconstruir una query anidada. Las optimizaciones no vuelven válidos los Entity/gid/ref antiguos de un slot reutilizado.

## Iteradores y callbacks con Entity y componentes

Para leer en secuencia, usa `query.iterate()` o `for (const entity of query)`. `query.iterateComponents()` produce un tuple readonly `[Entity, ...components]`. `query.forEachEntityComponents((entity, position, velocity) => {})` y `query.forEachStableEntityComponents(...)` pasan esos mismos datos de forma síncrona.

El snapshot del iterador se fija de forma diferida en el primer `next()`. Antes de cada yield se comprueban los filtros actuales y se vuelven a leer los componentes. No hay un structural guard entre yields. `reset` y `load` invalidan una iteración iniciada; después de `dispose`, `next()` falla. Un `break` temprano no mantiene el guard. Los iteradores crean objetos y tuples, así que no hay una evaluación de rendimiento independiente.

```ts
// doc-check: iterators-fast
import { all, component, createWorld } from 'forge-ecs';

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

for (const [current, p, v] of ecs.query(all(Position, Velocity))
    .iterateComponents()) {
    p.x += v.x;
}

ecs.dispose();
```
