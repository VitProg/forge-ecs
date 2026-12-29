# Components

[Full guide](index.md) · API **0.5.0**

Components hold per-entity facts that systems read or update, such as position or health. Keep behavior in systems and use components to describe the data those systems need. A component is defined by a factory that creates independent data:

```ts
const Health = component(() => {
    return { current: 100, max: 100 };
});
// Before use: ecs.types.component(Health).
const health = entity.add(Health);

health.current -= 10;
```

| Entity method     | Behavior                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------ |
| `add(def)`        | If absent, calls the factory and `onAdd`, then returns mutable data. If present, returns the existing value. |
| `ensure(def)`     | Adds defaults only when absent and returns the `Entity` for chaining.                                        |
| `set(def, value)` | Copies input data and sets/replaces the component, then returns the `Entity`.                                |
| `ref(def)`        | Returns mutable data for an existing component. Throws if it is absent.                                      |
| `read(def)`       | Returns the same data with shallow TypeScript `Readonly`.                                                    |
| `tryGet(def)`     | Returns mutable data or `undefined`.                                                                         |
| `has(def)`        | Checks for a registered component/tag/Multi/relation.                                                        |
| `delete(def)`     | Removes a component and returns whether it was removed.                                                      |

Prefer `ref` over a repeated `set` when changing individual fields:

```ts
entity.ref(health).current = 80;
```

## Standalone example

```ts
// doc-check: data-components-basics
import { component, createWorld } from '@forge-ecs/core';

type Position = {
    x: number;
    y: number;
};

const Position = component<Position>(() => {
    return { x: 0, y: 0 };
});
const ecs = createWorld();

ecs.types.component(Position);
ecs.initialize();

const player = ecs.newEntity();
const position = player.add(Position);

position.x += 3;

if (player.read(Position).x !== 3) {
    throw Error('Component reference should update stored data');
}

player.set(Position, { x: 40, y: 80 });

if (player.tryGet(Position)?.y !== 80) {
    throw Error('set should replace component data');
}

player.delete(Position);
ecs.dispose();
```

A factory defines an independent default value for each addition. Register the descriptor in `ecs.types`, then access its value through an entity. Generic parameters inferred from the descriptor are omitted in the signatures below.

| Method         | Signature                                             | When to use                                                      |
| -------------- | ----------------------------------------------------- | ---------------------------------------------------------------- |
| `add`          | `entity.add(def): T`                                  | Get the existing value or create a default and call `onAdd`.     |
| `ensure`       | `entity.ensure(def): Entity`                          | Ensure presence without replacing the current value.             |
| `set`          | `entity.set(def, value): Entity`                      | Replace the value after descriptor-based copying and validation. |
| `ref` / `read` | `entity.ref(def): T`, `entity.read(def): Readonly<T>` | Get an existing value. Throws if it is absent.                   |
| `tryGet`       | `entity.tryGet(def): T \| undefined`                  | Check presence and read without throwing.                        |
| `delete`       | `entity.delete(def): boolean`                         | Remove the component and run lifecycle cleanup.                  |

`read` provides only shallow TypeScript `Readonly`. It does not create an immutable copy or freeze nested objects. `set` copies input using the descriptor's `clone` or a shallow copy, then stores that copy. Replacing fields on the input object later does not change the component. A regular component reference already returned before deletion remains a JavaScript object, but it is no longer the stored value.

`set` replaces the component lifetime. The previous `onDelete` runs, then the new `onAdd`, and the query data cache is invalidated. This is a structural operation even when the set of types stays the same. `set` is forbidden in a stable pass, including when writing a numerically equal value.

## Copying and nested data

Without `clone`, `set` copies only the top level. Nested objects remain shared. Define `clone` when the component should own nested data:

```ts
const Inventory = component(
    () => {
        return { items: [] as number[] };
    },
    {
        clone: (value) => {
            return { items: [...value.items] };
        },
    },
);
```

`read` does not deep-freeze values. Nested arrays can still be mutated, and `Readonly<T>` protects only the top level at compile time. A saved regular JavaScript reference does not become a checked handle after `delete`. The object still exists, but it no longer belongs to the ECS. Do not use such references after delete/set/reset/load.

## Lifecycle

`onAdd` acquires a runtime resource, and `onDelete` releases it. Factories, `clone`, and codecs should prepare data without native ownership. `onDelete` must handle partially completed `onAdd` work because cleanup rollback runs if `onAdd` throws.

For resource-owning components, use explicit fields such as `handle: handle | undefined` and a separate codec that saves logical data only. Do not serialize a graphics or physics handle.

## Multiple components, batches, and copying

Descriptor/value pairs preserve each component's types.

A union descriptor must first be narrowed. A value for one possible type does not prove that it matches the selected runtime token. Positive and negative cases are also checked against declarations from an installed package.

```ts
// doc-check: batch-copy
import {
    all,
    component,
    createWorld,
    I32,
    multiComponent,
    numericComponent,
    tag,
} from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});
const Score = numericComponent({ value: I32 });
const items = multiComponent(() => {
    return { id: 0 };
});
const Active = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .component(Score)
    .multi(items)
    .tag(Active);
ecs.initialize();

const original = ecs.newEntity([Position, { x: 5 }], [Score, { value: 10 }]);

original.setMany([Position, { x: 7 }], [Score, { value: 20 }]);
original.multi(items)
    .add({ id: 42 });
original.setTag(Active);

const clone = original.clone();

clone.ref(Position).x = 99;

if (original.read(Position).x !== 7) {
    throw Error('Component copies should be independent');
}

const destination = ecs.newEntity();

original.copyTo(destination, Position, Score);
destination.copyFrom(original.gid, items);

const batch = ecs.newEntities(3, (entity, index) => {
    entity.setMany([Position, { x: index }], [Score, { value: index }]);
});

ecs.query(all(Score))
    .where((entity) => {
        return entity.read(Score).value < 3;
    })
    .setTag(Active);

if (
    batch.some((entity) => {
        return !entity.has(Active);
    })
) {
    throw Error('Query batch failed');
}

if (ecs.destroyEntities(batch) !== 3) {
    throw Error('Batch destruction failed');
}

ecs.dispose();
```

| API                                                      | Result and contract                                                                                                        |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `ecs.newEntity([P, value], [V, value])`                  | Creates an entity with several typed components.                                                                           |
| `entity.setMany([P, value], ...)`                        | Prepares copies of every value before the first replacement and returns the entity.                                        |
| `entity.addMany(P, V)`                                   | Ensures several types without replacing existing values.                                                                   |
| `entity.deleteMany(P, tag, Multi, relation)`             | Returns the number of unique removed types. Cleanup continues for the remaining types after a hook error.                  |
| `entity.hasAll(P, V)` / `hasAny(P, V)`                   | Checks whether all or any registered types are present. Empty `hasAll` is `true`, empty `hasAny` is `false`.               |
| `ecs.newEntities(count, initializer?)`                   | Returns an array of new entities. The initializer receives `entity` and `index`.                                           |
| `ecs.getEntities()`                                      | Returns an independent array of all live wrappers.                                                                         |
| `ecs.destroyEntities(iterable)`                          | Accepts unique `Entity`/GID values. Stale values from this world are skipped. Foreign values are rejected before deletion. |
| `ecs.destroyAllEntities()`                               | Removes all entities and retains systems/state/resources. Unlike reset, it does not increment the epoch.                   |
| `entity.clone(...types)` / `ecs.clone(source, ...types)` | Creates an entity. Without a type list, copies every present type.                                                         |
| `entity.copyTo(target, ...types)`                        | Copies to an `Entity`/GID and returns the target entity.                                                                   |
| `entity.copyFrom(source, ...types)`                      | Copies into the current entity and returns `this`.                                                                         |
| `ecs.copy(source, target, ...types)`                     | World facade with `Entity`/GID arguments.                                                                                  |
| `ecs.cloneEntities(iterable, ...types)`                  | Uses unique sources from the starting snapshot.                                                                            |

Clone/copy includes components, numeric components, tags, Multi (even an attached empty container), and outgoing relations. Each value uses descriptor `clone` or a shallow copy. Each Multi item is cloned once. Incoming links from other entities, resources, state, and receivers are not copied. Extra target types are retained. A selected type missing from the source is skipped. Self-copy makes no changes.

**This copies an entity, not a deep graph.** Link targets are retained, including a source's self-reference, so the clone will point to the original source. Independent trees need a domain-specific two-stage remap. Do not shallow-copy owned native handles. A clone hook prepares logical data, then `onAdd` acquires a separate resource.

If `clone`/`newEntity` with values fails, the new entity is removed. `newEntities`/`cloneEntities` clean up entities they created if a later batch step fails. Side effects on other entities from user hooks are not rolled back.

`setMany`/`copyTo` validate and detach data before the first replacement. Structural calls are forbidden during clone hooks. This is not a transaction for applying changes. If `onAdd` throws after an old target component was removed, the target may remain without it. A numeric record rejected during shared preparation does not change existing components.

`destroyEntities` attempts cleanup for all selected entities and aggregates errors. Its return count includes selected entities removed by cascades from other selected targets. It excludes unrelated cascaded entities outside the original set. Every mutating batch API is forbidden inside stable/column modes, even for an empty batch.

---

[← World and entity lifetimes](05-world-and-entities.md) · [Contents](index.md) · [Numeric components →](07-numeric-components.md)
