# @forge-ecs/pixi

Version 0.2.1 of `@forge-ecs/pixi` connects ForgeECS entities to PixiJS 8 display trees and targets `@forge-ecs/core` 0.5. It provides typed per-entity view references, model factories, visibility and transform synchronization, pointer selection requests, and cleanup during component deletion, entity destruction, reset, or world disposal.

## Quick start

```ts
import { Container } from 'pixi.js';
import { component, createWorld } from '@forge-ecs/core';
import { createPixiFeature, PixiVisual, setPixiVisual } from '@forge-ecs/pixi';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Rotation = component(() => {
    return { angle: 0 };
});
const stage = new Container();
const world = createWorld();

world.types.component(Position)
    .component(Rotation);
world.features.add(
    createPixiFeature({
        parent: stage,
        position: Position,
        rotation: Rotation,
    }),
);
world.initialize();
setPixiVisual(
    world.newEntity()
        .set(Position, { x: 10, y: 20 }),
    () => {
        return new Container();
    },
);
world.render(1 / 60);
```

A `PixiVisual` value holds a factory for one entity's model. `PixiView` holds its actual `Container` or `Sprite`. `PixiVisible` optionally overrides visibility and defaults to visible when absent. The primary API binds `position` to a component with numeric `x` and `y`, plus optional `rotation` with numeric `angle` in radians and `scale` with numeric `x` and `y`. Ordinary and numeric components are both supported. The feature registers the supplied descriptors and hides a view while its position component is absent. `readTransform` remains available only as an explicit custom-reader mode when an application uses a different transform layout.

Each feature receives its parent container at composition time. Separate worlds should create separate feature instances and stage trees. The default cleanup detaches and destroys the root and its children while preserving textures and texture sources. A `PixiVisual.destroy` callback can release per-instance resources. Shared textures, geometry, and other shared resources remain the responsibility of their owner. Factories that can fail after allocating a partial tree should call `scope.track(root, cleanup)` as soon as the root exists. The scope releases tracked roots if the factory throws before returning and de-duplicates roots and nested trees.

## Picking

Picking is enabled by default. Each created root gets Pixi's `eventMode = 'static'` and sends `PixiSelectionRequest` with its exact immutable `EntityGID`. The default `selection.gesture` is `pointerdown`, preserving immediate selection. Opt into a tap with `selection: { gesture: { mode: 'tap', movementThresholdPx: 5 } }`. The shared tap tracker requires the same pointer to go down and up, suppresses cancelled and outside releases, and permanently suppresses a gesture after movement exceeds the CSS-pixel threshold.

Set `selection.backgroundTarget` to an interactive display object to receive `PixiSelectionClearRequest` on its own gesture. The adapter does not change that object's `eventMode` or `hitArea`. A bubbled event from a child does not clear selection because its event target is the child. `PixiSelectionRequest.target` always remains an exact `EntityGID`. Consumers resolve the GID and own selection state, and handle the separate clear event when they want to deselect. Removing the `PixiView` unregisters its pointer listeners. `picking: false` disables root and background requests.

`PixiSelectionRequest` is an event descriptor. It is not a selection component and does not retain models or entities. Consumers decide what selection means for their application.

## Browser example

The browser example shows Sprite creation, numeric movement, pointer selection, visibility toggling, and entity deletion. It uses PixiJS's shared `Texture.WHITE`, demonstrating that entity cleanup preserves shared texture ownership.

```sh
pnpm --filter @forge-ecs/pixi example:browser
```

Open `http://127.0.0.1:4178`. Vite 8 requires Node 20.19+ or 22.12+. The package's Pixi runtime remains independent of Vite.

For a production bundle check, run `pnpm --filter @forge-ecs/pixi example:browser:build`.

## Snapshots and lifecycle

Pixi roots, pointer listeners, and factory functions are runtime data. Keep a serializable application-owned prefab identifier component with a stable ID on each visual entity. Before saving, remove `PixiView` and `PixiVisual` so view cleanup detaches roots and removes listeners, then call `world.save()`. After `world.load(snapshot)`, query the prefab identifiers, resolve each identifier in the application's factory registry, and set a new `PixiVisual` with `setPixiVisual`. The feature's render-phase creation system creates the roots on the next `world.render(0)`. Shared textures remain owned by the application and survive view cleanup. The runnable `examples/minimal.ts` demonstrates this explicit save, load, and rebind sequence. This is application-owned rehydration, not automatic universal restoration.

Core entity `clone()` and `copyFrom()` copy the logical `PixiVisual` descriptor while `PixiView`'s clone policy returns an empty runtime reference. The render-phase creation system then builds a separate root for the copied entity. Deleting that copy releases only its root and leaves the original entity's view intact.

Core component `onDelete` performs cleanup for direct component removal, entity destruction, `World.reset()`, and `World.dispose()`. Factory cleanup runs if creation succeeds but parent attachment or component installation fails. A factory must return an unattached root. Reusing an already-attached root for a second entity throws without destroying the first view. If a custom `PixiVisual.destroy` callback throws, the package attempts Pixi's default destruction and then reports an aggregate cleanup error.

The system defaults to the world's render phase. Set `phase: 'update'` and `order` for a different schedule. `createPixiCreateSystem` and `createPixiSyncSystem` are also exported for custom pipelines.

## Local checks

```sh
pnpm --filter @forge-ecs/pixi typecheck
pnpm --filter @forge-ecs/pixi test
pnpm --filter @forge-ecs/pixi example
pnpm --filter @forge-ecs/pixi example:browser:build
```

## Rendering diagnostics

Features expose world-owned runtime contexts through `PixiRenderContexts` / `Pixi3DRenderContexts`. Pass `renderer` for screen-space picking and, for 3D, `view` for camera projection. Optional `focusBounds` delegates explicit framing to the application camera or viewport controller. The contexts are runtime-only and become inactive when the world releases them. The optional [Pixi DevTools integration](https://www.npmjs.com/package/@forge-ecs/devtools-pixi) discovers them without changing the rendering pipeline.
