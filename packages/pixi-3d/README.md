# @forge-ecs/pixi-3d

[Changelog](CHANGELOG.md)

`@forge-ecs/pixi-3d` connects ForgeECS entities to PixiJS 3D display objects. The bridge keeps game data in ECS components and creates or updates a Pixi root for each visual entity.

## Mental model

An **entity** is the game object. Its components hold position, rotation, scale, and any gameplay state. `Pixi3DVisual` stores a factory that creates a display object for that entity. `Pixi3DView` is the live runtime reference to the created `Container3D` or `Mesh3D`. The feature's systems create and synchronize views during the ECS schedule.

The bridge owns each created root and its listeners. The application continues to own gameplay state, the host PixiJS application, and any geometry or materials shared between roots.

## Install

Peer requirements are ForgeECS Core `^0.5.0`, PixiJS `^8.24.0`, and `@pixi/3d` `^0.2.1`. The package uses `@forge-ecs/pixi` `^0.2.1` as a dependency.

```sh
pnpm add @forge-ecs/core@^0.5.0 @forge-ecs/pixi-3d@^0.2.1 pixi.js@^8.24.0 @pixi/3d@^0.2.1
```

## First scene

A feature connects ECS components to one parent `Container3D`. In this example, a logical 2D position maps to the ground plane. The mesh factory can then use that entity's position while the host application manages its canvas and render loop.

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

`createPixi3DFeature` registers the component descriptors passed to it. Call `world.initialize()` after adding features. Add the visual descriptor after initialization or before it. The next render pass creates the root and applies the entity pose. The example's geometry and material are shared resources owned by the application, so view cleanup does not destroy them.

## Choose a transform mode

For world-space 3D data, bind a component with numeric `x`, `y`, and `z` fields. An optional rotation component can contain Euler XYZ angles in radians or a quaternion with `x`, `y`, `z`, and `w`. An optional scale component has numeric XYZ fields and defaults to `(1, 1, 1)`.

For logical 2D game coordinates, pass a component with numeric `x` and `y` together with `plane: 'xz'`. The bridge maps those values to world X and Z. An optional `height` component with a numeric `height` field supplies world Y. In planar mode, a rotation component contains `angle` in radians. `mapLogicalXYToWorldXZ` and `planarAngleToYaw` are exported helpers for those conversions.

Components can be ordinary or numeric ForgeECS components. The typed binding mode can also accept `previousPosition`, `previousRotation`, `previousScale`, and `previousHeight` descriptors. With those fields configured, `world.render(alpha)` supplies the interpolation alpha. Add the `Pixi3DDynamic` tag to entities that should synchronize every render. Static entities synchronize at creation and again after `markPixi3DDirty(entity)`.

Use the custom-reader mode when the application's pose data does not fit the supported component shapes. Provide `readPose`, `getAlpha`, and `mapPose` together. `readPreviousPose` is optional. `Pixi3DPose` is the logical pose shape, and `Pixi3DWorldPosition` is the mapped world-position shape.

## Visibility

A view is visible when it has no `Pixi3DVisible` component. `setPixi3DVisible(entity, false)` stores the visibility value and marks a static view for synchronization. Set it back to `true` to show the view again. For a dynamic entity, the feature applies visibility during the next render synchronization.

## Runtime render context

When a feature is initialized with `createPixi3DFeature`, it registers a `Pixi3DRenderContext` in the world's `Pixi3DRenderContexts` resource. This runtime-only context exposes the configured parent, optional `View3D` and renderer, pose readers, and lookup/iteration helpers for live roots and batch leases. It is intended for integrations such as diagnostics or editor tooling. Read it from the world resource while the world is alive. World reset or disposal marks its contexts inactive, and contexts are not snapshot data.

`Pixi3DFeatureOptions.focusBounds` is an optional application callback. Integrations may call it with `Pixi3DBounds` to request camera framing. The package does not move or configure the camera itself. Supply `view`, `renderer`, and `focusBounds` explicitly when an integration needs them.

## Selection belongs to the application

Direct `Container3D` and `Mesh3D` roots request selection on `pointerdown` by default. To use taps, set `selection.gesture` to `{ mode: 'tap', movementThresholdPx: 5 }`. The gesture must start and finish with the same pointer and remain within the CSS-pixel movement threshold. Dragging, cancellation, and release outside the root suppress the request.

Set `selection.backgroundTarget` to an explicit interactive scene object to receive `Pixi3DSelectionClearRequest` when that object is tapped. The adapter does not set the target's `eventMode` or hit area. A bubbled event from a child does not clear selection because the target does not equal the configured background object.

`Pixi3DSelectionRequest` carries the exact `EntityGID`. The event does not select or retain an entity. Resolve the ID and update application-owned selection state in an event receiver. Handle the clear request separately. For `BatchedMesh3D`, the public pointer event does not identify an instance slot, so per-slot picking is not provided.

## Cleanup and resource ownership

Deleting `Pixi3DView`, deleting the entity, resetting the world, or disposing the world unregisters the root's listeners and releases its display root. `setPixi3DVisual(entity, create, destroy?)` installs a factory descriptor. Its optional `destroy` callback handles per-instance resources. The factory must return an unattached root.

`Pixi3DView` and `Pixi3DVisual` contain runtime references and factory functions. They are not serialized. For snapshots, store an application-owned serializable prefab identifier, remove runtime view and visual components before saving, then create new visuals from the application's factory registry after loading. Batch-slot leases must also be allocated again after loading.

Shared geometry, materials, textures, and batches remain the responsibility of their owner. Deleting one entity releases only its root or current batch slot. Cloning a visual descriptor does not copy a live view or batch lease.

## Batch slots

A `Pixi3DBatchSlotPool` allocates generation-checked leases for one `BatchedMesh3D`. Assign a lease to an entity with `setPixi3DBatchSlot`. The feature synchronizes owned slots alongside direct roots. Dispose the pool according to the host application's resource policy. Each entity deletion hides and releases only the slot lease it currently owns.

The lease provides guarded low-level operations for `setGeometry`, `setMatrix`, `setVisible`, and `readSnapshot`. Pass the owning entity's GID when operating on an entity-owned lease. `readSnapshot` returns a copied batch-local matrix and visibility state, with geometry included only after that lease set it. Stale generations or owner mismatches fail safely.

```ts
const pool = createPixi3DBatchSlotPool(batch);
const lease = pool.allocate();

if (lease) {
    setPixi3DBatchSlot(actor, lease);
}
// Keep `pool` alive while its slots are in use, then call pool.dispose().
```

The batch and its geometry and material are still application-owned. Batch-slot selection is not supported because the pointer event does not report the instance index.

## Common issues

- A root is absent or hidden when its position component is missing or its factory did not return an unattached display object.
- A static pose change is not visible until `markPixi3DDirty(entity)` is called. Add `Pixi3DDynamic` only when per-render synchronization is needed.
- A background tap does not clear selection when the configured target is not interactive or its hit area does not cover the intended surface. The adapter does not configure either property.
- A selection request refers to an entity that has already been deleted when `ecs.resolve(request.target)` returns no entity. Treat the GID as an identity to validate at handling time.
- A `BatchedMesh3D` hit cannot be mapped to an ECS entity by this package. Use an application-owned hit-testing adapter if slot selection is required.

## Browser example

From the workspace root, run:

```sh
corepack pnpm --filter @forge-ecs/pixi-3d example:browser
```

The Vite 8 development example requires Node.js 24 and listens at `http://127.0.0.1:4179`. It demonstrates movement, interpolation, visibility, selection, background clearing, and deletion. The browser entry is [`main.ts`](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/examples/browser/main.ts). Build it with `corepack pnpm --filter @forge-ecs/pixi-3d example:browser:build`.

## Public API reference

| Export                                                                                                                                             | Purpose                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createPixi3DFeature(options: Pixi3DFeatureOptions)`                                                                                               | Builds typed 3D, planar `plane: 'xz'`, or custom-reader features. `Pixi3DReadPose` and `Pixi3DMapPose` describe custom callbacks.                                                                                                                                      |
| `Pixi3DVisual`, `Pixi3DView`, `Pixi3DVisible`, `Pixi3DDynamic`, `Pixi3DDirty`                                                                      | Components and tags for factories, runtime roots, visibility, per-render synchronization, and one-shot dirty synchronization. Helpers include `setPixi3DVisual`, `setPixi3DVisible`, and `markPixi3DDirty`. `setPixi3DView` is the lower-level runtime-root installer. |
| `createPixi3DCreateSystem(...)`, `createPixi3DSyncSystem(...)`, `createPixi3DBatchSyncSystem(...)`                                                 | Low-level system factories for creating direct roots, synchronizing direct roots, and synchronizing batch slots.                                                                                                                                                       |
| `mapLogicalXYToWorldXZ`, `planarAngleToYaw`, `clampPixi3DAlpha`, `shortestYawDelta`, `interpolatePixi3DPose`                                       | Coordinate and interpolation helpers.                                                                                                                                                                                                                                  |
| `Pixi3DSelectionRequest`, `Pixi3DSelectionClearRequest`, `Pixi3DSelectionRequestData`, `Pixi3DSelectionClearRequestData`, `Pixi3DSelectionOptions` | Selection event descriptors, payload contracts, and gesture/background configuration.                                                                                                                                                                                  |
| `Pixi3DBatchSlot`, `Pixi3DBatchSlotData`, `Pixi3DBatchSlotLease`, `Pixi3DBatchSlotPool`, `createPixi3DBatchSlotPool`, `setPixi3DBatchSlot`         | Component, data, lease, allocator, and assignment API for batch slots. Leases expose guarded geometry, matrix, visibility, snapshot, and release operations.                                                                                                           |
| `Pixi3DRenderContexts`, `Pixi3DRenderContext`, `Pixi3DBounds`                                                                                      | Runtime resource and context for integrations that inspect live roots, batch slots, the parent, renderer, or view. Contexts become inactive when the world resource is removed. `focusBounds` is an application-provided camera callback.                              |

Pose shapes are `Pixi3DPose`, `Pixi3DQuaternion`, `Pixi3DPosition`, `Pixi3DPlanarPosition`, `Pixi3DEulerRotation`, `Pixi3DPlanarRotation`, `Pixi3DScaleComponent`, `Pixi3DScale`, and `Pixi3DWorldPosition`. The factory types are `Pixi3DFeatureOptions`, `Pixi3DVisualData`, `Pixi3DViewData`, `Pixi3DVisibleData`, and `Pixi3DCreationScope`. `Pixi3DDisplayObject` is `Container3D | Mesh3D`. The package re-exports `BatchedMesh3D`, `Container3D`, `Destroy3DOptions`, `Matrix4`, `Mesh3D`, and `PointData3D` as types. See the [API declarations](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/src/index.ts).

## Optional diagnostic highlighting

The feature exposes a lazy `createInspectionHighlight` callback in its render context. Custom render contexts can use `createPixi3DInspectionHighlight(parent)` to create the same session-owned controller. Call `update` with a direct node or a current batch-slot lease, then `clear` or `dispose` when inspection ends.

The outline uses depth-tested, expanded geometry and a soft outer layer. It shares source geometry without changing gameplay materials. Flat, deformed, billboarded, sheared, or unsupported direct materials fall back to the caller's screen-space highlight when `update` returns false.
