# @forge-ecs/pixi

`@forge-ecs/pixi` connects ForgeECS entities to PixiJS 8 display trees. It provides typed per-entity view references, model factories, visibility and transform synchronization, pointer selection requests, and cleanup during component deletion, entity destruction, reset, or world disposal.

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

Picking is enabled by default. Each created root gets Pixi's `eventMode = 'static'` and a `pointerdown` listener. The listener sends `PixiSelectionRequest` with the exact immutable `EntityGID`. Register an ECS event receiver to resolve the target with `world.resolve(request.target)` and update application-owned selection components. Removing the `PixiView` also removes the Pixi listener. Set `picking: false` to disable this behavior.

`PixiSelectionRequest` is an event descriptor. It is not a selection component and does not retain models or entities. Consumers decide what selection means for their application.

## Browser example

The browser example shows Sprite creation, numeric movement, pointer selection, visibility toggling, and entity deletion. It uses PixiJS's shared `Texture.WHITE`, demonstrating that entity cleanup preserves shared texture ownership.

```sh
pnpm --filter @forge-ecs/pixi example:browser
```

Open `http://127.0.0.1:4178`. Vite 8 requires Node 20.19+ or 22.12+. The package's Pixi runtime remains independent of Vite.

For a production bundle check, run `pnpm --filter @forge-ecs/pixi example:browser:build`.

## Snapshots and lifecycle

Pixi references, pointer listeners, and factory functions are runtime data and are not serialized. Automatic view restoration after snapshot load is not implemented. Applications must rebuild visual descriptors and run the creation system after loading logical data. Core entity `clone()` and `copyFrom()` copy the logical `PixiVisual` descriptor while `PixiView`'s clone policy returns an empty runtime reference. The render-phase creation system then builds a separate root for the copied entity. Deleting that copy releases only its root and leaves the original entity's view intact.

Core component `onDelete` performs cleanup for direct component removal, entity destruction, `World.reset()`, and `World.dispose()`. Factory cleanup runs if creation succeeds but parent attachment or component installation fails. A factory must return an unattached root. Reusing an already-attached root for a second entity throws without destroying the first view. If a custom `PixiVisual.destroy` callback throws, the package attempts Pixi's default destruction and then reports an aggregate cleanup error.

The system defaults to the world's render phase. Set `phase: 'update'` and `order` for a different schedule. `createPixiCreateSystem` and `createPixiSyncSystem` are also exported for custom pipelines.

## Local checks

```sh
pnpm --filter @forge-ecs/pixi typecheck
pnpm --filter @forge-ecs/pixi test
pnpm --filter @forge-ecs/pixi example
pnpm --filter @forge-ecs/pixi example:browser:build
```
