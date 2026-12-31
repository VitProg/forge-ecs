# @forge-ecs/pixi-3d

Typed lifecycle and render synchronization between ForgeECS and PixiJS 3D. Version 0.2.1 targets `@forge-ecs/core` 0.5, `@forge-ecs/pixi` 0.2, and `@pixi/3d` 0.2.1 with PixiJS 8.

## Direct 3D roots

Bind application-owned components directly. A 3D position component has numeric `x`, `y`, and `z`. A rotation component may hold Euler XYZ radians or a quaternion with `x`, `y`, `z`, and `w`. Scale uses numeric XYZ and defaults to `(1, 1, 1)` when omitted.

```ts
const Position3D = component(() => {
    return { x: 0, y: 0, z: 0 };
});
const Rotation3D = component(() => {
    return { x: 0, y: 0, z: 0 };
});

createPixi3DFeature({ parent, position: Position3D, rotation: Rotation3D });
```

For logical 2D coordinates, use `position: Position2D` together with `plane: 'xz'`. The component shape is numeric `x` and `y`, mapped to world X and Z. An optional `height` component with a numeric `height` field supplies world Y. `rotation` in this mode has an `angle` field in radians and is converted to engine yaw for a model facing local +X. `previousPosition`, `previousRotation`, `previousScale`, and `previousHeight` can bind prior-frame descriptors for render-alpha interpolation. Components may be ordinary or numeric ForgeECS components. `readPose`, `getAlpha`, and `mapPose` remain available together as a mutually exclusive custom-reader mode.

`mapLogicalXYToWorldXZ` maps logical XY into world XZ and uses `height` as world Y. For a model whose forward direction is local +X, `planarAngleToYaw(angle)` converts a logical XY heading to Pixi world yaw. Keep engine yaw values as engine yaw when constructing a pose directly.

`Pixi3DVisual.create(entity, scope)` returns one unattached `Container3D` or `Mesh3D` root. `scope.track` can register partial roots for cleanup if a factory throws. Each live root is owned by one entity. Deleting its `Pixi3DView` detaches and destroys the root while preserving shared geometry, material, and texture resources. Core entity cloning copies the logical visual descriptor while `Pixi3DView` cloning creates an empty runtime reference. The render system recreates an independent root for the copy from its factory. Batch slot leases are not cloned and must be allocated separately.

Static roots synchronize at creation and when marked with `markPixi3DDirty`. `setPixi3DVisible` updates visibility and schedules that synchronization. Add the `Pixi3DDynamic` tag to entities whose poses should be synchronized every render. In typed-binding mode, `world.render(alpha)` supplies the interpolation alpha. Yaw interpolation takes the shortest angular path and quaternion bindings use spherical interpolation.

## Picking and selection

Picking is enabled for direct roots by default. Each root receives Pixi 3D `eventMode = 'static'` and sends `Pixi3DSelectionRequest` with its exact immutable `EntityGID`, including world, epoch, id, and generation. The default `selection.gesture` is `pointerdown`, preserving immediate selection. Opt into a tap with `selection: { gesture: { mode: 'tap', movementThresholdPx: 5 } }`. The shared tracker requires the same pointer to go down and up, suppresses cancelled and outside releases, and permanently suppresses a gesture after movement exceeds the CSS-pixel threshold.

Set `selection.backgroundTarget` to an interactive 3D display object to receive the separate `Pixi3DSelectionClearRequest` event on its own gesture. The adapter does not change that object's `eventMode` or hit area. A bubbled event from a child does not clear selection because its 3D event target is the child. `Pixi3DSelectionRequest.target` always remains an exact `EntityGID`. Consumers resolve the GID and own selection state, and handle the clear event separately:

```ts
world.systems.addEventReceiver(Pixi3DSelectionRequest, (request, ecs) => {
    ecs.query(all(Selected))
        .forEach((selected) => {
            return selected.delete(Selected);
        });
    const entity = ecs.resolve(request.target);

    if (entity) {
        entity.setTag(Selected);
    }
});
world.systems.addEventReceiver(Pixi3DSelectionClearRequest, (_request, ecs) => {
    ecs.query(all(Selected))
        .forEach((selected) => {
            return selected.delete(Selected);
        });
});
```

The view component owns root listeners. Entity deletion, view deletion, reset, and world disposal unregister them. The background listener is removed with its system during world disposal. Cloned views start empty and receive listeners for their recreated root, so events from a clone carry its own exact GID. Set `picking: false` on `createPixi3DFeature` to disable root and background requests.

Per-slot picking for `BatchedMesh3D` is not supported. The installed engine exposes pointer targets at the `BatchedMesh3D` container level but its pointer payload and public batch API do not identify an instance slot. Batch selection therefore cannot be mapped to an ECS entity without an external hit-testing adapter.

## Batched slots

Create one `Pixi3DBatchSlotPool` for each `BatchedMesh3D` and assign returned leases with `setPixi3DBatchSlot(entity, lease)`. The feature synchronizes direct roots and owned batch slots. A lease is bound to the exact entity identity, including generation. Deletion hides and releases only that entity's current slot. The pool owns batch slot bookkeeping, while ECS components carry the per-entity lease. Dispose the pool and destroy the batch according to the application's resource ownership policy.

The batch synchronizer composes translation, full Euler or quaternion rotation, and scale into each slot matrix. Batch geometry and material remain externally owned.

## Minimal example

```ts
import { component, createWorld } from '@forge-ecs/core';
import { Container3D, Mesh3D } from '@pixi/3d';
import { createPixi3DFeature, Pixi3DVisual } from '@forge-ecs/pixi-3d';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const parent = new Container3D();
const world = createWorld();

world.types.component(Position);
world.features.add(
    createPixi3DFeature({
        parent,
        position: Position,
        plane: 'xz',
    }),
);
world.initialize();
world.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(Pixi3DVisual, {
        create: () => {
            return new Mesh3D();
        },
    });
world.render(0);
```

For the complete example with movement, selection, visibility, deletion, and interpolation, run `corepack pnpm --filter @forge-ecs/pixi-3d example:browser` from the workspace. The browser development example requires Node.js 24 for Vite 8. `corepack pnpm --filter @forge-ecs/pixi-3d example:browser:build` creates a production bundle.

## Snapshot behavior

Pixi roots, pointer listeners, and factory functions are runtime data. Keep a serializable application-owned prefab identifier component with a stable ID on each visual entity. Before saving, remove `Pixi3DView` and `Pixi3DVisual`; view cleanup removes listeners and roots while preserving shared geometry and material. Then call `world.save()`. After `world.load(snapshot)`, query the prefab identifiers, resolve each one in the application's factory registry, and set a new `Pixi3DVisual` with `setPixi3DVisual`. The feature's render system creates new roots on the next `world.render(0)`. The runnable `examples/minimal.ts` demonstrates this explicit direct-root rebind. It does not serialize runtime objects or provide automatic universal restoration.

Batch slot leases are also runtime data. After loading, allocate fresh leases from the application's `Pixi3DBatchSlotPool` and assign them separately. This package does not automatically restore batch slots. Cloned runtime view and slot components are empty so they cannot double-own a display object or lease.

## Rendering diagnostics

Features expose world-owned runtime contexts through `PixiRenderContexts` / `Pixi3DRenderContexts`. Pass `renderer` for screen-space picking and, for 3D, `view` for camera projection. Optional `focusBounds` delegates explicit framing to the application camera or viewport controller. The contexts are runtime-only and become inactive when the world releases them. The optional [Pixi DevTools integration](https://www.npmjs.com/package/@forge-ecs/devtools-pixi) discovers them without changing the rendering pipeline.

Batch leases provide `setGeometry(geometry, owner?)` and `readSnapshot(owner?)`. A snapshot copies the batch-local matrix and visibility, and reports geometry only when set through the lease. Stale leases or mismatched owners cannot read or modify the slot.
