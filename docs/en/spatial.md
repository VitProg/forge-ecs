# Spatial Index

[Changelog](changelog/spatial.md)

`@forge-ecs/spatial` adds a 2D uniform hash grid for finding nearby enemies, pickups, or other point-like entities. The package is bound to one `World`, reads position data from a typed component, and stores generation-safe entity identities.

## Install

```sh
pnpm add @forge-ecs/core @forge-ecs/spatial
```

## Create an index

Register the component and tags before `ecs.initialize()`. The package does not register them on the world's behalf.

```ts
import { F32, createWorld, numericComponent, tag } from '@forge-ecs/core';
import { createSpatialIndex } from '@forge-ecs/spatial';

const Position = numericComponent({
    x: F32,
    y: F32,
});
const Hostile = tag({ name: 'Hostile' });
const Pickup = tag({ name: 'Pickup' });

const ecs = createWorld();

ecs.types
    .component(Position)
    .tag(Hostile)
    .tag(Pickup);

const spatial = createSpatialIndex(ecs, {
    position: Position,
    readPosition(position) {
        return position;
    },
    cellSize: 8,
    maxCellsPerQuery: 16_384,
});

ecs.initialize();

const drone = ecs
    .newEntity()
    .set(Position, { x: 4, y: 3 })
    .setTag(Hostile);
const crate = ecs
    .newEntity()
    .set(Position, { x: 11, y: 2 })
    .setTag(Pickup);

spatial.update(drone);
spatial.update(crate);
```

`readPosition` receives the component as `Readonly<T>` and returns `{ x, y }`. It is called once per `update`. If it throws or returns invalid coordinates, the entity's previous valid index entry remains unchanged. The callback must be synchronous and must not call methods on the same spatial index.

## Numeric components

`numericComponent({ x: F32, y: F32 })` works with the same index API, as shown in the quick start above. `Entity.read()` returns a live read-only numeric record view backed by typed columns. The index reads the two scalars and stores them in its own entry during `update`, so `readPosition` can return `position` directly. This index updates one entity at a time and does not use `forEachColumns` for bulk updates. After changing `entity.ref(Position)`, call `spatial.update(entity)`. `F32` values use `Float32Array` precision and `F64` values use `Float64Array` precision. Regular `component()` definitions are also supported.

Runnable example: [spatial-search.ts](https://github.com/VitProg/forge-ecs/blob/main/packages/spatial/examples/spatial-search.ts).

## Query point centers

```ts
const hostiles = spatial.queryRadius({ x: 0, y: 0 }, 6, {
    allTags: [Hostile],
});
const closestPickup = spatial.nearest({ x: 0, y: 0 }, 20, {
    allTags: [Pickup],
});
const anyHostile = spatial.anyInRadius({ x: 0, y: 0 }, 12, {
    allTags: [Hostile],
});
```

Radius is inclusive. A zero radius matches an entry at the same point. `allTags` is an all-of filter, so every listed core `TagDef` must be present. `exclude` can omit one exact entity.

`queryRadius` gives the caller a new array on every call. It does not promise result ordering. `nearest` returns the closest entity inside `maxRadius`, or `undefined`; equal-distance ties have no ordering promise. The index uses `Math.hypot` for distance checks to avoid squared-distance overflow.

The grid indexes point centers. It does not store collision radii or test disk overlap. That behavior is outside this package's v1.

## Keep the index synchronized

The package does not observe field writes such as `entity.ref(Position).x = value`. After changing position data, call `spatial.update(entity)`. Call `spatial.remove(entity)` before or after destroying an entity. Removal matches the entity's full world/epoch/id/generation identity, so a stale wrapper cannot remove a newer entity that reused its slot.

Queries resolve each stored `EntityGID` through the bound world and skip stale entries. `World.reset()` changes the epoch and keeps registered systems/resources. After reset or snapshot load, rebuild explicitly:

```ts
spatial.clear();

for (const entity of ecs.query(all(Position))) {
    spatial.update(entity);
}
```

Here `all` is the core query filter. The caller should apply any game-specific inclusion rule while rebuilding. The package does not install a hidden reset/load hook or a full-query sync system.

Call `spatial.dispose()` when finished, preferably before `ecs.dispose()`. It clears stored entries. Calls after index disposal throw `Error`. There is no automatic disposal callback on the world.

## Bounds and cost

`cellSize` must be positive and finite. Query points, radii, and resulting cell coordinates must stay in the finite safe numeric range. Negative coordinates map with `Math.floor(coord / cellSize)`.

`maxCellsPerQuery` guards the number of cells in the query's rectangular bounding range. Its default is 16,384 as a finite safety policy. It is not a measured performance threshold. If the limit is exceeded, a query throws `RangeError` without returning partial results.

Cost depends on visited cells and entries in them. A dense cell can approach a full scan. The current API is manually synchronized. A future opt-in full-query adapter would cost O(N) per tick and is not part of this package version.

## Development checks

```sh
pnpm --filter @forge-ecs/spatial typecheck
pnpm --filter @forge-ecs/spatial test
pnpm --filter @forge-ecs/spatial example
```

[Package source](https://github.com/VitProg/forge-ecs/tree/main/packages/spatial) · [Package README](https://github.com/VitProg/forge-ecs/tree/main/packages/spatial/README.md)

## Group updates and reusable results

updateMany(entities) updates the supplied set in iteration order and retains other entries. It is a convenient group of normal updates, not automatic ECS tracking or direct numeric-column iteration. If the iterator or position reader throws, earlier updates remain applied.

queryRadiusInto(center, radius, target, options) clears and fills your array with exact matches. queryCandidatesInto applies the same tags and exclude filters but returns cell candidates without an exact radius check; the caller performs its own geometry test. Do not treat this buffer as distance-sorted.

The index stores the last published position. Call update or updateMany after coordinates change. Removing the position component does not automatically remove an entry: use remove. Destroyed entities are filtered using exact identity.
