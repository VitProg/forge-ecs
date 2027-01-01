# Pixi 3D views

[Changelog](changelog/pixi-3d.md)

`@forge-ecs/pixi-3d` connects ForgeECS entities to PixiJS 3D objects. ECS components hold gameplay data. A feature creates a Pixi display root from each entity's `Pixi3DVisual` factory and keeps that root synchronized with the entity.

## Install

Peer requirements are ForgeECS Core `^0.5.0`, PixiJS `^8.24.0`, and `@pixi/3d` `^0.2.1`. The package uses `@forge-ecs/pixi` `^0.2.1` as a dependency.

```sh
pnpm add @forge-ecs/core@^0.5.0 @forge-ecs/pixi-3d@^0.2.1 pixi.js@^8.24.0 @pixi/3d@^0.2.1
```

## A first scene

The parent `Container3D` is the part of the Pixi scene tree where the feature adds entity roots. This example binds a two-number game position to the ground plane. The example uses a cube so the root is visible when rendered.

```ts
import { component, createWorld } from '@forge-ecs/core';
import { CubeGeometry, FlatMaterial, Mesh3D, View3D } from '@pixi/3d';
import { createPixi3DFeature, Pixi3DVisual, setPixi3DVisual } from '@forge-ecs/pixi-3d';
import { Application } from 'pixi.js';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const world = createWorld();
const application = new Application();

await application.init();
document.body.appendChild(application.canvas);
const view = new View3D({ autoResize: true });

view.camera.position.set(8, 9, 12);
view.camera.lookAt({ x: 0, y: 0, z: 0 });
application.stage.addChild(view);
const geometry = new CubeGeometry();
const material = new FlatMaterial({ baseColor: '#49d5a4' });

world.features.add(
    createPixi3DFeature({
        parent: view.root,
        position: Position,
        plane: 'xz',
    }),
);
world.initialize();

const actor = world.newEntity()
    .set(Position, { x: 2, y: 3 });

setPixi3DVisual(actor, () => {
    return new Mesh3D({ geometry, material });
});
world.render(1);
actor.destroy();
world.dispose();
```

A feature registers its bound descriptors. Add features before `world.initialize()`. A visual can be installed before or after initialization. The next render pass creates its root and applies the current pose. The host PixiJS application still owns the canvas and render loop.

## Positions and movement

For world-space 3D coordinates, bind a component with numeric `x`, `y`, and `z`. Optional rotation data can be Euler XYZ angles in radians or a quaternion. Optional scale uses numeric XYZ and defaults to `(1, 1, 1)`.

For logical 2D coordinates, bind numeric `x` and `y` with `plane: 'xz'`. The bridge maps them to world X and Z. An optional `height` component supplies world Y. In this mode, rotation uses `angle` in radians. `mapLogicalXYToWorldXZ` and `planarAngleToYaw` expose the corresponding coordinate conversions.

Ordinary and numeric ForgeECS components work. To interpolate between simulation ticks, bind previous-frame descriptors such as `previousPosition`, `previousRotation`, `previousScale`, or `previousHeight`. `world.render(alpha)` provides the interpolation alpha for typed bindings. Add `Pixi3DDynamic` to synchronize an entity every render. Static roots synchronize at creation and after `markPixi3DDirty(entity)`.

If the application's data does not fit the typed shapes, use custom `readPose`, `getAlpha`, and `mapPose` callbacks together. `readPreviousPose` is optional. `Pixi3DPose` is the logical pose type and `Pixi3DWorldPosition` is the mapped world-position type.

## Visibility

A root is visible when `Pixi3DVisible` is absent. `setPixi3DVisible(entity, false)` stores a visibility value and marks a static root for synchronization. Passing `true` shows it again. Dynamic roots apply visibility on the next render update.

## Runtime render context

After initialization, `createPixi3DFeature` registers a `Pixi3DRenderContext` in the world's `Pixi3DRenderContexts` resource. The runtime context exposes the configured parent, optional `View3D` and renderer, pose readers, and lookup or iteration helpers for live roots and batch leases. It supports integrations such as diagnostics or editor tooling. Read it from the world resource while the world is alive. Reset or disposal marks contexts inactive, and they are not snapshot data.

The optional `Pixi3DFeatureOptions.focusBounds` callback belongs to the application. An integration can call it with `Pixi3DBounds` to request camera framing. The package does not move or configure the camera. Supply `view`, `renderer`, and `focusBounds` explicitly when an integration needs them.

## Selection

Direct `Container3D` and `Mesh3D` roots request selection on `pointerdown` by default. Set `selection.gesture` to `{ mode: 'tap', movementThresholdPx: 5 }` to require a matching pointer-up within the CSS-pixel movement threshold. Dragging, cancellation, and release outside the root suppress selection.

An explicitly configured interactive object can be passed as `selection.backgroundTarget`. A tap on that object emits `Pixi3DSelectionClearRequest`. The adapter does not set the target's `eventMode` or hit area. A bubbled event from a child does not clear selection because its target is the child.

`Pixi3DSelectionRequest` carries the exact entity GID. It is a request event. The application resolves the GID and owns selected state. `Pixi3DSelectionClearRequest` is a separate request to clear that state. The public pointer event for `BatchedMesh3D` does not expose a slot index, so per-slot picking is unavailable.

## Cleanup and batching

Removing `Pixi3DView`, destroying an entity, resetting the world, or disposing the world removes root listeners and releases that root. `setPixi3DVisual(entity, create, destroy?)` installs a factory. A custom `destroy` callback can release per-instance resources. Return an unattached root from the factory.

`Pixi3DView` and `Pixi3DVisual` contain runtime-only references or functions. They are not serialized. For snapshots, store an application-owned serializable prefab ID, remove runtime visual components before saving, and create new visuals from the application's registry after loading.

Shared geometry, materials, textures, and batches remain owned by the application. Each `Pixi3DBatchSlotPool` allocates generation-checked leases for one `BatchedMesh3D`. Assign a lease with `setPixi3DBatchSlot(entity, lease)`. Entity deletion hides and releases only its current lease. Batch slots are synchronized by the feature or by the exported `createPixi3DBatchSyncSystem` in a custom pipeline.

A lease also exposes guarded low-level `setGeometry`, `setMatrix`, `setVisible`, and `readSnapshot` operations. Pass the owning entity GID for an entity-owned lease. `readSnapshot` returns a copy of the batch-local matrix and visibility state, and includes geometry only after that lease sets it. Stale generations and owner mismatches are rejected safely.

```ts
const pool = createPixi3DBatchSlotPool(batch);
const lease = pool.allocate();

if (lease) {
    setPixi3DBatchSlot(actor, lease);
}
// Keep the pool while its slots are in use, then call pool.dispose().
```

Batch pointer hits cannot be mapped to ECS entities by this package because the event does not report the instance index.

## Troubleshooting

- A root is hidden when its position component is absent. Check the bound descriptor and the entity's components.
- Static pose changes need `markPixi3DDirty(entity)`. Use `Pixi3DDynamic` when every-render synchronization is required.
- Background clearing needs an interactive target with an appropriate hit area. The adapter does not configure either property.
- Resolve every selection GID when handling the event. The entity may have been deleted after the request was sent.
- A hit on `BatchedMesh3D` does not identify a slot. Use an application-owned hit-testing adapter if slot selection is required.

## Browser example

From the workspace root, run `corepack pnpm --filter @forge-ecs/pixi-3d example:browser`. The Vite 8 development example requires Node.js 24 and listens at `http://127.0.0.1:4179`. It shows movement, interpolation, visibility, selection, background clearing, and deletion. See the [browser entry](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/examples/browser/main.ts). Build it with `corepack pnpm --filter @forge-ecs/pixi-3d example:browser:build`.

## Public API reference

| API                                                                                                                                                | Contract                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createPixi3DFeature(options: Pixi3DFeatureOptions)`                                                                                               | Creates typed 3D, planar, or custom-reader features. Custom readers use `Pixi3DReadPose` and `Pixi3DMapPose`.                                                                                                                             |
| `Pixi3DVisual`, `Pixi3DView`, `Pixi3DVisible`, `Pixi3DDynamic`, `Pixi3DDirty`                                                                      | Components and tags for factory data, runtime roots, visibility, per-render sync, and dirty sync. Helpers include `setPixi3DVisual`, `setPixi3DVisible`, and `markPixi3DDirty`. `setPixi3DView` installs a root directly.                 |
| `createPixi3DCreateSystem(...)`, `createPixi3DSyncSystem(...)`, `createPixi3DBatchSyncSystem(...)`                                                 | Low-level system factories for creating direct roots and synchronizing roots or batch slots.                                                                                                                                              |
| `mapLogicalXYToWorldXZ`, `planarAngleToYaw`, `clampPixi3DAlpha`, `shortestYawDelta`, `interpolatePixi3DPose`                                       | Coordinate and interpolation helpers.                                                                                                                                                                                                     |
| `Pixi3DSelectionRequest`, `Pixi3DSelectionClearRequest`, `Pixi3DSelectionRequestData`, `Pixi3DSelectionClearRequestData`, `Pixi3DSelectionOptions` | Selection event descriptors, payloads, and gesture/background settings.                                                                                                                                                                   |
| `Pixi3DBatchSlot`, `Pixi3DBatchSlotData`, `Pixi3DBatchSlotLease`, `Pixi3DBatchSlotPool`, `createPixi3DBatchSlotPool`, `setPixi3DBatchSlot`         | Component, data, lease, allocator, and assignment API for batch slots.                                                                                                                                                                    |
| `Pixi3DRenderContexts`, `Pixi3DRenderContext`, `Pixi3DBounds`                                                                                      | Runtime resource and context for integrations that inspect live roots, batch slots, the parent, renderer, or view. Contexts become inactive when the world resource is removed. `focusBounds` is an application-provided camera callback. |

Pose shapes include `Pixi3DPose`, `Pixi3DQuaternion`, `Pixi3DPosition`, `Pixi3DPlanarPosition`, `Pixi3DEulerRotation`, `Pixi3DPlanarRotation`, `Pixi3DScaleComponent`, `Pixi3DScale`, and `Pixi3DWorldPosition`. Other exported types include `Pixi3DVisualData`, `Pixi3DViewData`, `Pixi3DVisibleData`, `Pixi3DCreationScope`, `Pixi3DDisplayObject`, and `Pixi3DBatchSlotData`. The package re-exports `BatchedMesh3D`, `Container3D`, `Destroy3DOptions`, `Matrix4`, `Mesh3D`, and `PointData3D` as types. See the [API declarations](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/src/index.ts).
