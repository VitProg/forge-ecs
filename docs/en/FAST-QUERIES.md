# Fast Queries and Numeric Components

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

API version **0.4.0**. Current results, methodology, and recommendations are in [benchmarks and API guidance](24-benchmarks.md).

The new modes extend the regular `Query.forEach` API. Types are inferred from descriptors. Game code does not need string lookups, `any`, or required type casts.

## Choosing a mode

| API                                      | Callback data                               | Structural changes inside the callback                                |
| ---------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------- |
| `forEach(entity => ...)`                 | `Entity`, regular `ref`/`read` access       | Allowed under the snapshot contract                                   |
| `forEachComponents((p, v) => ...)`       | Components from `all`, in declaration order | Allowed. Passed references remain valid until their lifetime changes. |
| `forEachStable(entity => ...)`           | `Entity`, regular `ref`/`read` access       | Forbidden                                                             |
| `forEachStableComponents((p, v) => ...)` | Components directly                         | Forbidden                                                             |
| `forEachColumns((ids, p, v) => ...)`     | Matching IDs and TypedArray columns         | Forbidden. Numeric components only.                                   |

Callbacks run synchronously. In stable and column modes, update component fields directly during the pass. Run add/ensure/set/delete/destroy, tag changes, Multi presence changes, and link changes in the next system or after the pass. Even adding a component that is already present counts as a forbidden structural call. A thrown error releases the guard through `finally`, so regular operations are allowed again afterward. Events, state, and resources do not change entity composition and may be used inside a stable pass.

## Components without repeated references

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

Parameters contain only guaranteed components from root-level `all` filters and `all` filters inside `and`. Declaration order is preserved across multiple `all` filters. `any`/`or`/`not`, graph filters, tags, Multi, and relations do not add data parameters. To access `p` under an `or` condition, use `query(all(P), or(...))` instead of hiding `all(P)` inside an optional branch.

Regular `forEach` and `forEachComponents` snapshot candidate composition at the start of the pass. Entities that become matching or are created during the pass are not added. Destroyed, recycled, or no-longer-matching entities are skipped. A `set` on a future entity's component gives the next callback its new value. A nested pass on the same Query sees current composition and does not overwrite the outer snapshot.

Passed component references describe data as it was at callback entry. Do not use old references after `set`, `delete`, or `destroy`. A regular object reference may become detached, while a numeric reference view rejects stale access. Use `forEachStableComponents` when component lifetimes must remain unchanged throughout the callback.

## Numeric storage and direct columns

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

`F32`/`F64`/`I32`/`U32` define the actual representation: `Float32Array`, `Float64Array`, `Int32Array`, or `Uint32Array`. Record fields have the TypeScript type `number`. Field names and physical column types are inferred from the schema. No runtime wrappers or per-element checks are added.

An arbitrary `number`, `entity.id`, or `id + 1` does not provide this guarantee. Reading with such an index remains `number | undefined`. An explicit widening such as `const x: Float32Array = position.x` drops the guarantee. Prefer inference with `const x = position.x`. A `subarray` is also an ordinary array with a different indexing model. Accessing `ids[i]` with an ordinary numeric `i` requires a presence check. `for...of` immediately gives you a confirmed ID.

This is not a full borrow or region system. Do not mix IDs and columns from different callbacks or retain them for a later frame. TypeScript does not prove lifetime and does not catch every generalized indexed-access case. These limitations remain part of the caller's contract, as with raw buffers.

Regular `Entity.ref`, `read`, and `set` work with numeric components too. A reference view is created lazily and uses current backing buffers after they grow. Removing and re-adding a component makes its old view stale. `entity.ensure(position)` adds default zero values without requiring a reference view and returns the same `Entity` for chaining.

IDs expose a readonly interface without `set` or `fill`. Do not mutate them through JavaScript or by bypassing the type system. IDs and columns are borrowed buffers available only during the callback. Do not retain them for a later frame or use them after `await`, structural changes, reset/load, or dispose. Storage growth may replace a TypedArray. For a durable reference, use `EntityGID` and resolve it later.

Raw column writes use regular TypedArray semantics. `I32`/`U32` can convert values and `F32` rounds them. They bypass numeric validation in `ref`/`set`, so the system is responsible for staying within valid ranges and avoiding `NaN`/`Infinity`. This mode is for validated numeric work, not arbitrary nested objects.

## What stays consistent

In 0.4.0, `all`/`none`/`any` and `and`/`or`/`not` can be nested freely. `or` does not duplicate entities. `where(predicate)` checks current fields on each pass, does not participate in the membership cache, and rejects structural calls while the predicate runs. `count`/`any`/`first`/`one`/`contains` and `toArray`/`entities` use the same contract. With columns, `where` also builds matching IDs on every pass.

`relatedTo`/`relatedFrom` select direct neighbors of a fixed GID. `reachableTo`/`reachableFrom` select transitive reachability. `withTarget`/`withSource` check neighbor filters. Changing the target of an existing relation invalidates the cache. Endpoint filters do not rebind to a new lifetime after load/destroy. Create them again using the current GID.

`Query.add`/`set`/`delete`/`setTag`/`clone`/`destroy` are structural batch operations. They use the starting snapshot and are forbidden inside stable/column modes, even when the result is empty. Details about copying and BFS are in the [full guide](index.md).

All modes share one world, descriptor set, lifecycle hooks, generations, and snapshot format. Numeric components are saved with a typed codec. Regular/stable queries can be reused after reset/load. A shared query cache is invalidated when lifetime or composition changes, while an outer snapshot remains intact during a nested rebuild. Optimizations do not make stale `Entity`/GID/reference values valid after a slot is reused.

## Iterators and entity-component callbacks

For sequential reads, use `query.iterate()` or `for (const entity of query)`. `query.iterateComponents()` yields a readonly tuple `[Entity, ...components]`. `query.forEachEntityComponents((entity, position, velocity) => {})` and `query.forEachStableEntityComponents(...)` pass the same data synchronously.

An iterator captures its snapshot lazily on the first `next()`. Before each yield it checks current filters and reads component values again. There is no structural guard between yields. `reset` and `load` invalidate an iteration that has started. After `dispose`, `next()` throws. An early `break` does not retain a guard. Iterators create objects and tuples, and have not received a separate performance evaluation.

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
