# @forge-ecs/destructible2d

Backend-neutral staged 2D destruction state. It batches local-space cutter polygons by exact entity identity and base revision, runs one union/difference per dirty target, stages immutable fragment data, and changes tracked target revisions only after the host acknowledges its atomic apply.

This package owns no ForgeECS World, Rapier body, renderer, score, damage policy, or game loop. `DestructionGid` is a transport identity DTO structurally compatible with Core's `EntityGID`. A host adapts it to its ECS identity and performs physics/render application before calling `acknowledgeApply`.

## Install

```sh
npm install @forge-ecs/destructible2d@0.1.0 @forge-geometry2d/core@0.1.0
```

## Stage and acknowledge a split

```ts
import { createPolygonSet } from '@forge-geometry2d/core';
import { Clipper2WasmEarcutBackend } from '@forge-geometry2d/core/clipper2wasm';
import { DestructionController } from '@forge-ecs/destructible2d';

const geometry = await Clipper2WasmEarcutBackend.create({ unitsPerUnit: 1000 });
const world = Symbol('example-world');
const sourceGid = { world, epoch: 0, id: 1, generation: 0 };
const target = createPolygonSet(
    [
        {
            outer: [
                { x: -5, y: -4 },
                { x: 5, y: -4 },
                { x: 5, y: 4 },
                { x: -5, y: 4 },
            ],
            holes: [],
        },
    ],
    geometry.precision,
);
const cutter = createPolygonSet(
    [
        {
            outer: [
                { x: -0.5, y: -5 },
                { x: 0.5, y: -5 },
                { x: 0.5, y: 5 },
                { x: -0.5, y: 5 },
            ],
            holes: [],
        },
    ],
    geometry.precision,
);
const service = new DestructionController(geometry);
service.registerTarget(sourceGid, target);
service.queueCut({ sourceGid, baseRevision: 0, cutter });
const event = service.processTick(1, 1).events[0];
if (!event || event.type !== 'split') throw new Error('Expected two fragments');

// A host replaces its source entity and registers these fresh identities after applying physics/render data.
const fragmentGids = event.fragments.map((_, index) => ({
    world,
    epoch: 0,
    id: index + 2,
    generation: 0,
}));
const committed = service.acknowledgeApply(event, fragmentGids);
if (!committed.accepted) throw new Error(committed.reason);
console.log(committed.targets.map((target) => target.geometry.revision));
```

`GeometryBackend` is injected. Each event contains connected polygons, actual triangulation triangles, convex pieces, revision metadata, and source-local center-of-mass offsets. There is no physics mass or velocity policy.

`queueCut` rejects missing or stale identities, targets with a staged commit, and queue overflow. `processTick(tick, maxTargets)` is a synchronous work quota. It performs at most one cutter union and one polygon difference for each selected dirty target. `maxPendingApplyEvents` (default 256) bounds prepared events awaiting host acknowledgement. When that cap is full, remaining targets stay queued and `deferredTargets` reports them. A prepared event remains staged until successful host apply acknowledgement. For a failed host apply, the host may unregister and re-register the source with its pre-apply geometry to clear that staged attempt.

`acknowledgeApply` validates exact world/epoch/GID generations and fragment count. Carve keeps the source GID and advances its revision. Split requires fresh fragment GIDs in the same world and epoch. Destroy requires no fragment GIDs. Returned target snapshots are the committed geometry registrations for subsequent cuts.

## Example

The runnable [`examples/headless.mjs`](examples/headless.mjs) performs the same operation. The host supplies real child GIDs only after its entity and physics/render apply succeeds. This initial `0.1.0` release is being prepared and has not yet been published.
