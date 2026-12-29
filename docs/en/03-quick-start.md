# First Working Example

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Full guide](index.md) · API **0.4.0**

This example creates a world with entities that have position and velocity, then updates them in a system.

```ts
// doc-check: quick-start
import { all, component, createWorld, none, tag } from 'forge-ecs';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Velocity = component(() => {
    return { x: 0, y: 0 };
});
const Dead = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity)
    .tag(Dead);
ecs.systems.addUpdate((dt, world) => {
    world.query(all(Position, Velocity), none(Dead))
        .forEachStableComponents((p, v) => {
            p.x += v.x * dt;
            p.y += v.y * dt;
        });
});
ecs.initialize();

const ship = ecs
    .newEntity()
    .set(Position, { x: 10, y: 20 })
    .set(Velocity, { x: 6, y: 0 });

ecs.update(0.5);

if (ship.read(Position).x !== 13) {
    throw Error('Movement check failed');
}

ecs.dispose();
```

First define and register the types and systems, then call `initialize`. After that, the host creates entities and runs stages. Components can also be used before `initialize`, but queries and frame stages require an initialized world. The usual bootstrap should follow the order shown here.

## What each step does

1. `component` describes the factory for a starting record and infers its TypeScript type. Values do not yet belong to any entity.
2. `ecs.types` associates descriptors with this world's storage. The same descriptor can be registered in independent worlds, but their records are not shared.
3. `addUpdate` stores a system callback. It runs when `ecs.update` is called, not during registration.
4. `initialize` runs feature bootstrap and system lifecycle setup. Queries and frame stages are available afterward.
5. `set` creates or replaces data on a specific entity. The query selects entities with both required components and without `dead`.
6. `forEachStableComponents` provides ready-to-use records. This example changes their fields and does not create or delete entities in the callback.
7. `dispose` ends system lifecycles and releases data owned by the world.

With `dt = 0.5` and speed 6, the coordinate changes by 3. ForgeECS does not define a time unit. Applications usually pass seconds and use the same unit consistently across systems.

## Extending the example

To access `entity.gid` and components together, replace the iteration with `forEachStableEntityComponents`. To spawn or delete entities in response to a detection, send an event first and handle it in another system. For manual `for...of` iteration, see [query iterators](08-queries.md#iterators).

---

[← Installation and setup](02-installation.md) · [Contents](index.md) · [Descriptors and types →](04-descriptors-and-types.md)
