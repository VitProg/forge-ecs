# Pixi 3D ECS views

Connects ECS entities to @pixi/3d models. Use it for cities, vehicles, and other 3D scenes: components own gameplay data while typed Pixi3DView references own display instances.

## DevTools

Install the optional renderer inspector with `pnpm add -D @forge-ecs/devtools @forge-ecs/devtools-pixi`. Attach it after creating the world in development. Open the Scene tab to inspect views and batch slots. The 2D and 3D integrations are discovered from the world.

```ts
if (import.meta.env.DEV) {
    const { attachDevtools } = await import('@forge-ecs/devtools-pixi');
    const connection = attachDevtools(ecs);

    import.meta.hot?.dispose(() => {
        connection.dispose();
    });
}
```

[DevTools](devtools.md) · [@forge-ecs/devtools-pixi](https://github.com/VitProg/forge-ecs-devtools/blob/main/packages/devtools-pixi/README.md)

## Install

```sh
pnpm add @forge-ecs/core @forge-ecs/pixi-3d pixi.js @pixi/3d
```

## Example

```ts
import { component, createWorld } from '@forge-ecs/core';
import { Container3D } from '@pixi/3d';
import {
    createPixi3DFeature,
    mapLogicalXYToWorldXZ,
    Pixi3DDynamic,
    Pixi3DVisual,
} from '@forge-ecs/pixi-3d';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const parent = new Container3D();
const ecs = createWorld();

ecs.types.component(Position);
ecs.addFeature(
    createPixi3DFeature({
        parent,
        readPose(entity) {
            return entity.tryGet(Position);
        },
        getAlpha() {
            return 1;
        },
        mapPose: mapLogicalXYToWorldXZ,
    }),
);
ecs.initialize();
const actor = ecs.newEntity()
    .set(Position, { x: 2, y: 3 })
    .setTag(Pixi3DDynamic)
    .set(Pixi3DVisual, {
        create() {
            return new Container3D();
        },
    });

ecs.render(0);
actor.destroy();
ecs.dispose();
```

## Browser example

The browser demo shows movement, pointer selection, visibility toggling, entity deletion, and pose interpolation. From the workspace root, run `corepack pnpm --filter @forge-ecs/pixi-3d example:browser`. The Vite 8 development server requires Node.js 24 and listens at `http://127.0.0.1:4179`. The browser entry is [`main.ts`](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/examples/browser/main.ts). To build the browser example for production, run `corepack pnpm --filter @forge-ecs/pixi-3d example:browser:build`.

## Selection

Direct 3D roots request selection on `pointerdown` by default. Opt in to tap gestures through `selection.gesture` to require the same pointer and keep movement within the CSS-pixel threshold. Dragging, cancellation, and release outside suppress the request. The default threshold is 5 CSS pixels.

Set `selection.backgroundTarget` to an explicit interactive 3D background object to emit `Pixi3DSelectionClearRequest` on tap. `Pixi3DSelectionRequest` carries the exact entity GID, which the application can validate with `ecs.resolve`. These events are requests only. The application owns selection state and decides how to apply or clear it.

## Coordinates and smooth movement

mapLogicalXYToWorldXZ maps logical x/y to ground x/z; height sets elevation. yaw is the engine rotation around the vertical axis. Use planarAngleToYaw for a logical Rotation.angle: positive XY rotation maps to negative yaw for a model facing +X.

Provide readPreviousPose and getAlpha to interpolate position and shortest-path yaw between ticks. Pixi3DDynamic enables per-frame updates. Static objects synchronize on creation and after markPixi3DDirty; setPixi3DVisible also marks the change.

## Model ownership and batching

Deleting Pixi3DView releases the instance while preserving shared geometry and materials. Runtime references are not serialized and must not be copied as ordinary gameplay data: copy the model descriptor and create another view.

BatchedMesh3D uses a separate slot lease. Entity deletion releases only its own slot. A stale lease generation must not hide a new owner or change its matrix; the application owns the shared batch and resources.

## Independent model factories

Buildings, trees, benches, streetlights, shelters, cars, and buses are developed in the separate Pixi Procedural library without an ECS dependency. This bridge connects those models to entities.

[Pixi Procedural](https://github.com/VitProg/pixi-procedural).
