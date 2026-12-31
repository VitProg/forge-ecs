# Pixi ECS views

Connects ECS entities to PixiJS 2D display objects. Components and systems manage model creation, transform, visibility, and deletion; PixiView stores a direct Container or Sprite reference.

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
pnpm add @forge-ecs/core @forge-ecs/pixi pixi.js
```

## Example

```ts
import { component, createWorld } from '@forge-ecs/core';
import { Container } from 'pixi.js';
import { createPixiFeature, PixiVisual } from '@forge-ecs/pixi';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const ecs = createWorld();
const stage = new Container();

ecs.types.component(Position);
ecs.addFeature(
    createPixiFeature({
        parent: stage,
        readTransform(entity) {
            const position = entity.tryGet(Position);

            return position ? { x: position.x, y: position.y } : undefined;
        },
    }),
);
ecs.initialize();
const actor = ecs.newEntity()
    .set(Position, { x: 30, y: 40 })
    .set(PixiVisual, {
        create() {
            return new Container();
        },
    });

ecs.render(0);
actor.destroy();
ecs.dispose();
```

## How it works

PixiVisual provides the factory, PixiView owns the live reference, and PixiVisible controls visibility. readTransform reads the entity components you need: Position and Rotation can be separate regular or numeric components. Systems run in ecs.render by default, independently of the gameplay pause.

## Responsibilities and limits

Component or entity deletion, reset, and dispose release the instance and its listeners while preserving shared textures. Direct roots request selection on `pointerdown` by default. Opt in to a tap gesture with `selection.gesture` to require the same pointer and keep movement within the CSS-pixel threshold. Dragging, cancellation, and release outside suppress the request. The default threshold is 5 CSS pixels.

Set `selection.backgroundTarget` to an explicit interactive background object to emit `PixiSelectionClearRequest` when that target is tapped. `PixiSelectionRequest` carries the exact entity GID, which the application can validate with `ecs.resolve`. Both events are requests. The application owns selection state and decides how to apply or clear it. Pure Pixi model factories live in a separate library. Automatic view restoration from snapshots is not implemented yet.

[Example source](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/examples/minimal.ts).

## Browser example

The browser demo shows Sprite creation, numeric movement, pointer selection, visibility toggling, and entity deletion. It uses PixiJS's shared `Texture.WHITE` to demonstrate that entity cleanup preserves shared texture ownership. From the workspace root, run:

```sh
pnpm --filter @forge-ecs/pixi example:browser
```

Open `http://127.0.0.1:4178`. The browser entry is [`main.ts`](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/examples/browser/main.ts). To build the browser example for production, run `pnpm --filter @forge-ecs/pixi example:browser:build`.

If gameplay pause stops ecs.update(), keep selection processing in the frame phase: an explicit event receiver can be consumed by a render system. Picking then remains available while the simulation is stopped.
