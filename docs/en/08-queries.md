# Queries and Iteration Modes

[Full guide](index.md) · API **0.4.0**

Queries select entities by the data and tags your current operation needs. Use them inside systems instead of manually scanning every entity, and choose a traversal method that matches whether you need values, entities, or stable structure. The examples below compare filters, iteration forms, and mutation guards.

```ts
const moving = ecs.query(all(position, velocity), none(dead));
```

Root Query filters are combined with logical AND. `all` requires every listed type, `none` excludes every listed type, and `any` requires at least one. Components, tags, Multi, and relations are supported. A query without conditions selects all live entities. Component Added/Changed/Mut tracking is not implemented yet.

## Logical operators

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
    throw Error('Duplicate or missing matches');
}

const either = ecs.query(or(all(Melee), all(Ranged)));

if (
    either.first() !== fighter ||
    either.one() !== fighter ||
    !either.contains(fighter.gid)
) {
    throw Error('Query terminals failed');
}

fighter.setTag(Dead);

if (query.any()) {
    throw Error('Query cache was not invalidated');
}

ecs.dispose();
```

| Filter                       | Meaning                                                        |
| ---------------------------- | -------------------------------------------------------------- |
| `all(A, B)`                  | Both A and B are present.                                      |
| `none(A, B)`                 | Both A and B are absent.                                       |
| `any(A, B)`                  | A or B is present, including when both are present.            |
| `and(filter1, filter2, ...)` | Every nested condition matches.                                |
| `or(filter1, filter2, ...)`  | At least one condition matches. Each entity is processed once. |
| `not(filter)`                | The condition is false for a live entity.                      |

Empty `all`/`none`/`and` are true. Empty `any`/`or` are false. `not` is evaluated against live entities, not unused slots. Nesting uses explicit functions and is not limited to a fixed number of filter overloads.

## API matrix

| Query method              | Callback                                 | Storage                   | Structural changes             |
| ------------------------- | ---------------------------------------- | ------------------------- | ------------------------------ |
| `forEach`                 | `(entity) => void`                       | Object and numeric        | Snapshot semantics.            |
| `forEachComponents`       | `(p, v, ...) => void`                    | Object, numeric, or mixed | Snapshot semantics.            |
| `forEachStable`           | `(entity) => void`                       | Object and numeric        | Forbidden during the pass.     |
| `forEachStableComponents` | `(p, v, ...) => void`                    | Object, numeric, or mixed | Forbidden during the pass.     |
| `forEachColumns`          | `(ids, pColumns, vColumns, ...) => void` | Numeric components only   | Forbidden during the callback. |

Use `forEach`/`forEachStable` when the callback needs an entity/GID or additional entity methods. The component variants work well when processing data without repeated `ref` calls. Columns remove the per-entity callback and accessor objects from the inner loop.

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

## Callback argument order

Components/Columns arguments correspond to **guaranteed component descriptors from root `all` filters and `all` filters inside `and`**, in declaration order. Tags/Multi/relations only filter. `any`/`or`/`not` and graph filters do not add data arguments, even if a branch contains `all`. Such a component might be absent.

```ts
ecs.query(all(active, position), all(velocity), none(dead))
    .forEachComponents((p, v) => {
        /* p is position, v is velocity */
    });
```

When there are no `all` components, a Components callback receives zero arguments. `forEachColumns` requires at least one numeric component and does not allow regular object components in `all`. Tags/Multi/relations are allowed as filters. Do not widen descriptor types into an untyped collection if you want to preserve exact tuple inference.

`query(or(all(P), all(V)))` does not pass `p`/`v` as required arguments. Use an Entity callback with `tryGet`, or move a required `all(P)` outside the `or` branch. For example, `query(all(P), or(all(V), all(A)))` passes only `p`. Even the same `all(P)` in both `or` branches is not inferred automatically as guaranteed. Write it explicitly outside for a clear API.

## Snapshot semantics for `forEach` and `forEachComponents`

Candidate composition is captured at the start of the pass. Entities created or made to match in a callback are included only in the next pass. Destroyed or no-longer-matching entities are skipped. A new wrapper in a recycled ID slot does not replace the original candidate.

If a future candidate receives a component through `set`, `forEachComponents` passes its current value rather than a removed cached reference. A nested Query, including the same instance, gets its own cursor and does not overwrite the outer pass snapshot.

Mutations are not rolled back when a callback throws. In `forEachComponents`, do not keep applying a previously received `p` if you removed/replaced its component through another entity access inside the same callback.

## Stable contract

Structural operations are locked for the **entire world**, including calls from nested queries and hooks. You cannot create/destroy an entity, add/ensure/set/delete components, change tags/relations, or create a new Multi container. The call is rejected before component lifecycle hooks run. Even adding a component that is already present is a forbidden request.

You can change fields, read data, send events, and use resources/state. An already attached Multi container has its own record API. That does not grant permission to change entity composition. For a predictable pipeline, accumulate and apply commands in separate systems.

The lock is released in `finally`, including when the callback throws. A nested regular `forEach` does not weaken an outer stable guard. Do not save a callback and execute it asynchronously. These APIs are for synchronous passes.

## Caching

Identical queries share a prepared binding. Matching entities/IDs and, when needed, component references are reused between structural changes. Updating `p.x` does not invalidate the cache. `newEntity`, `destroy`, presence changes, `set` replacement, `reset`, and `load` do invalidate it.

The first pass after a change includes cache construction. Later steady-state passes cost less. Do not apply a warmed microbenchmark result to a frame with spawning and destruction without measuring the rebuild. Save one Query when registering a system. Avoid creating thousands of unique filters without a need.

## `where`, lookups, and Query batch operations

`where` is not part of the membership cache. Fields are checked again on every pass and terminal call. Sequential `where` predicates are combined with AND and short-circuit. A predicate must be a synchronous boolean and have no side effects. Structural calls are blocked while it runs, even in regular `forEach`. The library does not freeze field writes, so the application must keep the predicate pure.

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
    throw Error('where must observe changed values');
}

values[0]!.ref(Energy).value = 10;

if (query.first() !== values[0] || query.one() !== values[0]) {
    throw Error('Predicate was not reevaluated');
}

ecs.dispose();
```

| Method                            | Behavior                                                                                       |
| --------------------------------- | ---------------------------------------------------------------------------------------------- |
| `count()` / `entitiesCount()`     | Number of matching entities. Without `where`, it uses the current cache.                       |
| `any()`                           | Whether at least one matches. Short-circuits.                                                  |
| `first()`                         | First entity or `undefined`.                                                                   |
| `one()`                           | Returns an entity only for exactly one result, otherwise `undefined`.                          |
| `contains(Entity/gid)`            | Checks current filters. A stale entity from this world returns false. A foreign entity throws. |
| `toArray()` / `entities()`        | Copy of the wrapper array. Manual iteration does not recheck lifetimes.                        |
| `add(P, V)`                       | Calls ensure on each matching entity.                                                          |
| `set(P, value)`                   | Makes a separate descriptor-based copy for each entity.                                        |
| `delete(P, tag, Multi, relation)` | Cleans up all selected types/candidates and aggregates hook errors.                            |
| `setTag(tag, ...)`                | Sets tags.                                                                                     |
| `clone(...types)`                 | Clones the starting snapshot. New clones are not added to this batch.                          |
| `destroy()`                       | Removes matching entities from the snapshot.                                                   |

`add`/`set`/`delete`/`setTag` return the number of processed entities, not the number of changed fields/components. `clone` returns a new entity array. `destroy` returns the number removed from the selected set. `add`/`set` may stop on a hook error after partial results. They do not automatically roll back all earlier entities. An error in `where` stops the pass. Batch mutations cannot run inside stable/column modes, even when the result is empty.

`where` with `forEachColumns` builds a new matching-ID list for each pass. It preserves column types, but adds predicate/selection cost. It is not equivalent to the pure column kernel in the benchmark. For a safe manual iteration with mutations, prefer `forEach` over `forEach` on a previously returned `toArray`.

## Iterators

`query.iterate()` and `[Symbol.iterator]()` lazily capture a snapshot on the first `next()`. Entities created or appearing again after that point are not included in the current pass. Before each yield, current composition and `where` are checked again. Component values are read immediately before yielding.

`for (const entity of query)` yields `Entity`. `query.iterateComponents()` yields a separate readonly tuple `[Entity, ...mandatory component values]` for each entity. `forEachEntityComponents((entity, position, velocity) => {})` and stable `forEachStableEntityComponents` invoke a callback synchronously and pass the same values as separate arguments.

An iterator holds no structural guard between `yield` points. Component references have the same lifetime as references from regular `forEachComponents`. `reset` and `load` invalidate an iterator that has started. After `dispose`, the next `next()` throws. Early exit with `break` does not leave a guard behind. Iterators are convenient for sequential reads but allocate iterator objects and tuples. They do not have a separate performance evaluation.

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

## Iteration signatures and choosing a mode

| Call                                            | Callback/result                                  | Choose this when                                                                          |
| ----------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `query.forEach(callback)`                       | `(entity: Entity) => void`                       | The callback needs a GID, Entity methods, or compound checks.                             |
| `query.forEachComponents(callback)`             | `(...values: T[]) => void`                       | It needs only guaranteed component values during a regular snapshot pass.                 |
| `query.forEachEntityComponents(callback)`       | `(entity, ...values) => void`                    | The entity and values are needed in the same callback.                                    |
| `query.forEachStableEntityComponents(callback)` | `(entity, ...values) => void`                    | Structural changes must be forbidden for the entire world.                                |
| `query.forEachColumns(callback)`                | `(ids, ...columns) => void`                      | Every selected required component is numeric, and the kernel should iterate matching IDs. |
| `query.iterate()`                               | `IterableIterator<Entity>`                       | Step-by-step reads with a lazy snapshot at the first `next()`.                            |
| `query.iterateComponents()`                     | `IterableIterator<readonly [Entity, ...values]>` | Iteration with a new tuple and mandatory values.                                          |
| `query.where(predicate)`                        | `Query<T>`                                       | Create a query that checks current data on each pass.                                     |
| `query.first()` / `one()`                       | `Entity \| undefined`                            | Get the first result or the sole result, respectively.                                    |

`where` does not change starting presence predicates and is not part of the membership cache. The predicate runs again for each current candidate. A field change can affect the next pass of the same Query. The predicate itself runs synchronously under structural protection, but the library does not prevent object field writes from inside the predicate. Keep it pure so results do not depend on iteration order.

An iterator captures candidates on the first `next()`, not when `iterate()` is called. No structural guard is held between `next()` calls, so consumer code may modify the world. `reset`/`load` still reset the iteration generation. Do not keep yielded component references past their component lifetime. Callback iterations are synchronous and do not support async callbacks.

[← Numeric components](07-numeric-components.md) · [Contents](index.md) · [Tags →](09-tags.md)
