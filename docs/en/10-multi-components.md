# Multi Components

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Full guide](index.md) · API **0.4.0**

Repeated records work well for hits, accumulated commands, and small collections attached to an entity:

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
    throw Error('Multi/links');
}

ownerEntity.destroy();

if (rock.targets(ownerRelation).length !== 0) {
    throw Error('Relation cleanup');
}

ecs.dispose();
```

| `MultiValue` API       | Purpose                                                                                  |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `length`               | Active record count.                                                                     |
| `add(value?)`          | Copies a record, uses the factory when no value is supplied, and returns the new record. |
| `get(index)`           | Mutable record. An invalid index throws `RangeError`.                                    |
| `remove(index, true)`  | Removes a record while preserving order and shifting later records.                      |
| `remove(index, false)` | Moves the last record into the removed record's position.                                |
| `clear()`              | Removes all records and runs cleanup.                                                    |
| `values()`             | New array of active references, not a deep copy.                                         |

`entity.multi(def)` creates a container when none is attached. Even an empty created container counts as the Multi type for `all`. `clear` removes records but not the type from the entity. Use `entity.delete(hit)` to remove the type itself.

A container belongs to the entity lifetime and to that specific attachment. A removed view does not revive when Multi is attached again. Internal arrays and simple records may be reused. Do not retain `get`/`values` references after `remove`/`clear`. `clone`/`onAdd`/`onDelete` have the same ownership roles as with regular components. Reuse does not guarantee zero allocations.

## Record operations

`multiComponent(create, options?)` defines the record factory and descriptor lifecycle. Register its type with `ecs.types.multi(def)`. `entity.multi(def)` returns the container for this attachment. Its first call can change entity composition, so do not call it inside a stable/columns callback if the container has not already been created.

| API                                    | Signature       | Semantics                                                                            |
| -------------------------------------- | --------------- | ------------------------------------------------------------------------------------ |
| `entity.multi(def)`                    | `MultiValue<T>` | Returns the attached container, creating one if absent.                              |
| `values.add(value?)`                   | `T`             | Creates/copies a record and runs its add lifecycle.                                  |
| `values.get(index)`                    | `T`             | Returns a mutable record and validates the index.                                    |
| `values.remove(index, ordered = true)` | `void`          | With `true`, shifts later records. With `false`, fills the gap with the last record. |
| `values.clear()`                       | `void`          | Removes active records and attempts cleanup for each one.                            |
| `values.values()`                      | `readonly T[]`  | Returns a new array of references to active records.                                 |

`values()` protects the internal backing array but does not copy records. Descriptor `clone` is used for input values and entity copying. `onDelete` runs for removed records. If a cleanup hook throws, the remaining cleanup hooks still run, then an `AggregateError` is thrown. Lifecycle hooks must be synchronous and must not perform forbidden structural world changes.

[← Tags](09-tags.md) · [Contents](index.md) · [Relations and graphs →](11-relations-and-graphs.md)
