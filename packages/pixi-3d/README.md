# @forge-ecs/pixi-3d

Typed lifecycle and render synchronization between ForgeECS and PixiJS 3D. The package targets `@forge-ecs/core` 0.5 and `@pixi/3d` 0.2.1 with PixiJS 8.

## Direct 3D roots

Register your own pose component types, then add `createPixi3DFeature` with a runtime `Container3D` parent, a `readPose(entity)` adapter, `getAlpha()`, and a `mapPose` adapter. The feature registers view and visibility types, creates visual roots, and synchronizes them in the render phase. Pose components remain application-owned. `Pixi3DPose` uses logical `x` and `y`, optional `height`, Euler angles in radians, and optional uniform or per-axis scale.

`mapLogicalXYToWorldXZ` maps logical XY into world XZ and uses `height` as world Y. For a model whose forward direction is local +X, `planarAngleToYaw(angle)` converts a logical XY heading to Pixi world yaw. Keep engine yaw values as engine yaw when constructing a pose directly.

`Pixi3DVisual.create(entity, scope)` returns one unattached `Container3D` or `Mesh3D` root. `scope.track` can register partial roots for cleanup if a factory throws. Each live root is owned by one entity. Deleting its `Pixi3DView` detaches and destroys the root while preserving shared geometry, material, and texture resources. Core entity cloning copies the logical visual descriptor while `Pixi3DView` cloning creates an empty runtime reference. The render system recreates an independent root for the copy from its factory. Batch slot leases are not cloned and must be allocated separately.

Static roots synchronize at creation and when marked with `markPixi3DDirty`. `setPixi3DVisible` updates visibility and schedules that synchronization. Add the `Pixi3DDynamic` tag to entities whose poses should be synchronized every render. The optional `readPreviousPose` adapter and `getAlpha` enable linear pose interpolation and shortest-path yaw interpolation.

## Batched slots

Create one `Pixi3DBatchSlotPool` for each `BatchedMesh3D` and assign returned leases with `setPixi3DBatchSlot(entity, lease)`. The feature synchronizes direct roots and owned batch slots. A lease is bound to the exact entity identity, including generation. Deletion hides and releases only that entity's current slot. The pool owns batch slot bookkeeping, while ECS components carry the per-entity lease. Dispose the pool and destroy the batch according to the application's resource ownership policy.

The batch synchronizer composes translation, full Euler rotation, and scale into each slot matrix. Batch geometry and material remain externally owned.

## Minimal example

```ts
import { component, createWorld } from '@forge-ecs/core';
import { Container3D, Mesh3D } from '@pixi/3d';
import {
    createPixi3DFeature,
    mapLogicalXYToWorldXZ,
    Pixi3DVisual,
} from '@forge-ecs/pixi-3d';

const Position = component(() => {
    return { x: 0, y: 0, height: 0, yaw: 0 };
});
const parent = new Container3D();
const world = createWorld();

world.types.component(Position);
world.features.add(
    createPixi3DFeature({
        parent,
        readPose: (entity) => {
            return entity.tryGet(Position);
        },
        getAlpha: () => {
            return 1;
        },
        mapPose: mapLogicalXYToWorldXZ,
    }),
);
world.initialize();
world.newEntity()
    .set(Position, { x: 0, y: 0, height: 0, yaw: 0 })
    .set(Pixi3DVisual, {
        create: () => {
            return new Mesh3D();
        },
    });
world.render(0);
```

For the complete example with movement, selection, visibility, deletion, and interpolation, run `corepack pnpm --filter @forge-ecs/pixi-3d example:browser` from the workspace. The browser development example requires Node.js 24 for Vite 8. `corepack pnpm --filter @forge-ecs/pixi-3d example:browser:build` creates a production bundle.

## Snapshot behavior

Runtime Pixi roots, slot leases, and snapshot restoration are not implemented by this package. Cloned runtime view and slot components are empty so they cannot double-own a display object or lease. Recreate visual roots and leases from application-owned logical data after restoring a world.
