# @forge-ecs/spatial

[Changelog](CHANGELOG.md)

A small 2D uniform hash grid for finding nearby enemies, pickups, or other point-like entities in a ForgeECS world.

## Install

```sh
pnpm add @forge-ecs/core @forge-ecs/spatial
```

## Quick start

```ts
import { F32, createWorld, numericComponent, tag } from '@forge-ecs/core';
import { createSpatialIndex } from '@forge-ecs/spatial';

const Position = numericComponent({
    x: F32,
    y: F32,
});
const Hostile = tag({ name: 'Hostile' });

const ecs = createWorld();

ecs.types
    .component(Position)
    .tag(Hostile);

const spatial = createSpatialIndex(ecs, {
    position: Position,
    readPosition(position) {
        return position;
    },
    cellSize: 8,
});

ecs.initialize();
const drone = ecs
    .newEntity()
    .set(Position, { x: 4, y: 3 })
    .setTag(Hostile);

spatial.updateMany([drone]);

const nearby = spatial.queryRadius({ x: 0, y: 0 }, 6, {
    allTags: [Hostile],
});
const nearest = spatial.nearest({ x: 0, y: 0 }, 20, {
    allTags: [Hostile],
});
const found = spatial.anyInRadius({ x: 0, y: 0 }, 6);
const reusableNearby = spatial.queryRadiusInto({ x: 0, y: 0 }, 6, []);

if (nearby[0] !== drone || nearest !== drone || !found || reusableNearby[0] !== drone) {
    throw new Error('Spatial lookup failed.');
}

drone.ref(Position).x = 30;
spatial.update(drone);
spatial.remove(drone);
spatial.dispose();
ecs.dispose();
```

`createSpatialIndex` reads positions through the supplied `ComponentDef` and reader. Call `update(entity)` after the entity moves. Call `remove(entity)` when it is destroyed or should leave the index. The package does not observe direct component field changes.

Removing the position component does not automatically remove its cached entry. Call `remove(entity)` when an entity should stop participating in spatial queries. Querying an entity whose position component was removed still uses its last indexed point until removal or world destruction.

`updateMany(entities)` upserts an iterable in iteration order. It retains entries omitted from the iterable, so it is suitable for updating a moving subset. It is incremental rather than atomic. If iteration or position reading throws, prior upserts remain and later values are not visited. Use `clear()` followed by `updateMany()` for a full rebuild when membership is not tracked elsewhere.

## Numeric components

`numericComponent({ x: F32, y: F32 })` also supports bulk column sync. `updateNumericColumns()` reads scalar values directly from the typed columns and upserts all entities matching the index's position component. Entities omitted from that component remain indexed, matching `updateMany` semantics.

```ts
spatial.updateNumericColumns();
```

The index owns the query and callback, so borrowed columns never escape their valid pass or get paired with IDs from a different query. Ordinary components can continue using `updateMany` or `update`. `F32` values use `Float32Array` precision and `F64` values use `Float64Array` precision.

Runnable example: [spatial-search.ts](examples/spatial-search.ts).

## Query behavior

- The grid stores 2D point centers. A radius query includes points at the exact boundary using `distance <= radius`.
- `queryRadius` returns a new caller-owned `Entity[]`. Result order is unspecified and the array is not reused by later queries.
- `queryRadiusInto` clears and fills a caller-owned reusable array with exact radius matches. `queryCandidatesInto` fills the same kind of array with broadphase candidates in cells touched by the radius bounding square. Candidate results may lie outside the circle and require caller-side exact filtering when needed. Both APIs apply `allTags` and `exclude` and return the target array. Results represent entities resolved during the query. The index does not keep the array current after the call. Reusing the same target overwrites its previous contents.
- `nearest(point, maxRadius)` returns one nearest live entity in that radius, or `undefined`. Tie selection is unspecified.
- `allTags` uses existing ForgeECS tags. Every listed tag must be present. Tags are checked on each live candidate.
- `exclude` omits one exact entity identity, including its world, epoch, id, and generation.
- `maxCellsPerQuery` limits cells in the square bounding the query. The finite default is 16,384 cells as a safety policy, not a performance guarantee. A query beyond the configured limit throws `RangeError` and does not return a partial result.
- Inputs must be finite. Negative radii and unsafe cell coordinates are rejected. Negative positions use `Math.floor` cell mapping.

This is not a physics broadphase. It does not test overlap between entity disks. Broadphase candidate queries use point-center cells and intentionally skip exact radius distance checks.

## Lifecycle

Register the position component and tags with `ecs.types` before `ecs.initialize()`. The index does not register types or systems. When a position changes, call `update`. On entity removal, call `remove`. After `ecs.reset()` or loading a world snapshot, call `clear()` and update every entity that belongs in the index. ForgeECS does not send this package a reset/load hook.

Call `spatial.dispose()` before disposing the world when the index is no longer needed. Disposal clears the index. All later index operations throw `Error`.

## Cost and limits

A lookup visits cells intersecting the query bounds and checks the entries in those cells. Dense cells can make a query approach a full scan. A very large radius can cover many cells and is guarded by `maxCellsPerQuery`. The package does not claim a fixed frame cost or capacity.

## Development

```sh
pnpm --filter @forge-ecs/spatial typecheck
pnpm --filter @forge-ecs/spatial test
pnpm --filter @forge-ecs/spatial example
```
