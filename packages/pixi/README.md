# @forge-ecs/pixi

`@forge-ecs/pixi` connects ForgeECS entities to PixiJS 8 display trees. The first release slice provides typed entity-held view references, model factories, visibility and transform synchronization, and cleanup during component deletion, entity destruction, reset, or world disposal.

## Quick start

```ts
import { Container } from 'pixi.js';
import { component, createWorld } from '@forge-ecs/core';
import { createPixiFeature, PixiVisual, setPixiVisual } from '@forge-ecs/pixi';

const Position = component(() => {
return { x: 0, y: 0, angle: 0 }
});
const stage = new Container();
const world = createWorld();

world.features.add(
    createPixiFeature({
        parent: stage,
        transform: Position,
        readTransform: (value) => {
return { x: value.x, y: value.y, rotation: value.angle }
},
    }),
);
world.initialize();
setPixiVisual(
    world.newEntity()
.set(Position, { x: 10, y: 20, angle: 0 }),
    () => {
return new Container()
},
);
world.render(1 / 60);
```

A `PixiVisual` value holds a factory for one entity's model. `PixiView` holds its actual `Container` or `Sprite`. `PixiVisible` optionally overrides visibility and defaults to visible when absent. Supply a typed application transform component and a reader that returns pixel-space `x`, `y`, and optional radians `rotation`.

Each feature receives its parent container at composition time, so separate worlds can own separate stage trees. The default cleanup detaches and destroys the root and its children while preserving textures and texture sources. A `PixiVisual.destroy` callback can release extra per-instance resources. Shared textures, geometry, and other shared resources remain the responsibility of their owner. Factories that can fail after allocating a partial tree should call `scope.track(root, cleanup)` as soon as the root exists. The scope releases tracked roots if the factory throws before returning.

The runtime Pixi references and factory functions are not snapshot data. Restore logical descriptors in application code and recreate views after loading. This package does not depend on Pixi 3D.

## Lifecycle and limitations

Core component `onDelete` performs cleanup for direct component removal, entity destruction, `World.reset()`, and `World.dispose()`. Factory cleanup runs if creation succeeds but parent attachment or component installation fails. `PixiView` must remain the ownership component for the display root. Removing `PixiVisual` alone retains an already-created view. The system defaults to the world's render phase. Set `phase: 'update'` and `order` when the application needs a different schedule. `createPixiCreateSystem` and `createPixiSyncSystem` are also exported for custom pipelines.

## Local checks

```sh
pnpm --filter @forge-ecs/pixi test
pnpm --filter @forge-ecs/pixi example
```
