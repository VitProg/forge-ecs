# Componentes Multi

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Guía completa](index.md) · API **0.4.0**

Los registros repetibles sirven para impactos, comandos acumulados y conjuntos pequeños de datos asociados a una entidad:

```ts
// doc-check: multi-and-links
import { all, createWorld, multiComponent, relation } from 'forge-ecs';

const hit = multiComponent(() => {
    return { amount: 0 };
});
const ownerRelation = relation({ onTargetDelete: 'remove' });
const ecs = createWorld();

ecs.types.multi(hit)
    .relation(ownerRelation);
ecs.initialize();

const ownerEntity = ecs.newEntity();
const rock = ecs.newEntity()
    .link(ownerRelation, ownerEntity);
const hits = rock.multi(hit);

hits.add({ amount: 10 });
hits.add({ amount: 20 });

let damage = 0;

ecs.query(all(hit))
    .forEach((entity) => {
        const values = entity.multi(hit);

        for (let i = 0; i < values.length; i++) {
            damage += values.get(i).amount;
        }

        values.clear();
    });

if (damage !== 30 || ecs.sources(ownerRelation, ownerEntity).length !== 1) {
    throw Error('Multi/relaciones');
}

ownerEntity.destroy();

if (rock.targets(ownerRelation).length !== 0) {
    throw Error('Limpieza de la relación');
}

ecs.dispose();
```

| API de MultiValue      | Uso                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| `length`               | Número de registros activos                                                                |
| `add(value?)`          | Copia el registro o usa la factory si no se proporciona value; devuelve el registro propio |
| `get(index)`           | Devuelve el registro mutable; un índice incorrecto lanza `RangeError`                      |
| `remove(index, true)`  | Elimina y desplaza el resto para conservar el orden                                        |
| `remove(index, false)` | Sustituye la entrada eliminada por la última                                               |
| `clear()`              | Elimina todos los registros y ejecuta la limpieza                                          |
| `values()`             | Devuelve un array nuevo de referencias activas, no una copia profunda                      |

`entity.multi(def)` crea un contenedor si aún no existe. Un contenedor vacío ya creado cuenta como presencia del tipo Multi en `all`. `clear` elimina los registros, pero no quita el tipo de la entidad; para ello usa `entity.delete(hit)`.

El contenedor está vinculado al ciclo de vida de la entidad y al de su attachment. Una vista eliminada no vuelve a activarse al crear otro Multi. El array interno y los registros sencillos pueden reutilizarse; no conserves referencias obtenidas con `get`/`values` tras `remove`/`clear`. `clone`, `onAdd` y `onDelete` tienen las mismas responsabilidades de ownership que en los componentes ordinarios. La reutilización no garantiza cero asignaciones.

---

## Operaciones sobre registros

`multiComponent(create, options?)` define una factory de registros y el descriptor del ciclo de vida, mientras que `ecs.types.multi(def)` registra el tipo. `entity.multi(def)` devuelve el contenedor de esa attachment concreta. La primera llamada puede cambiar la composición de la entidad, así que no la invoques dentro de un callback stable/columns si el contenedor aún no existe.

| API                                    | Firma           | Semántica                                                                          |
| -------------------------------------- | --------------- | ---------------------------------------------------------------------------------- |
| `entity.multi(def)`                    | `MultiValue<T>` | Devuelve el contenedor asociado y lo crea si falta                                 |
| `values.add(value?)`                   | `T`             | Crea/copia un registro y ejecuta el ciclo de vida de adición                       |
| `values.get(index)`                    | `T`             | Devuelve el registro mutable; comprueba el índice                                  |
| `values.remove(index, ordered = true)` | `void`          | Con `true` desplaza lo siguiente; con `false` llena el hueco con la última entrada |
| `values.clear()`                       | `void`          | Elimina todos los registros activos e intenta limpiar cada uno                     |
| `values.values()`                      | `readonly T[]`  | Devuelve un array nuevo de referencias a registros activos                         |

`values()` protege el array interno de respaldo, pero no copia los registros. `clone` del descriptor se usa para los valores de entrada y para copiar entidades; `onDelete` se ejecuta para los registros eliminados. Si un hook lanza un error durante la limpieza, se ejecutan los demás hooks y después se lanza `AggregateError`. Los hooks de ciclo de vida deben ser síncronos y no realizar cambios estructurales prohibidos en el mundo.

[← Tags](09-tags.md) · [Índice](index.md) · [Relaciones →](11-relations-and-graphs.md)
