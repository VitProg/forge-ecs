# Pixi ECS views

Connects ECS entities to PixiJS 2D display objects. Components and systems manage model creation, transform, visibility, and deletion; PixiView stores a direct Container or Sprite reference.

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

Component or entity deletion, reset, and dispose release the instance and its listeners while preserving shared textures. A click emits PixiSelectionRequest with an exact GID; consumers validate it with ecs.resolve. Pure Pixi model factories live in a separate library. Automatic view restoration from snapshots is not implemented yet.

[Example source](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/examples/minimal.ts).

## Browser example

The browser demo shows Sprite creation, numeric movement, pointer selection, visibility toggling, and entity deletion. It uses PixiJS's shared `Texture.WHITE` to demonstrate that entity cleanup preserves shared texture ownership. From the workspace root, run:

```sh
pnpm --filter @forge-ecs/pixi example:browser
```

Open `http://127.0.0.1:4178`. The browser entry is [`main.ts`](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/examples/browser/main.ts). To build the browser example for production, run `pnpm --filter @forge-ecs/pixi example:browser:build`.

If gameplay pause stops ecs.update(), keep selection processing in the frame phase: an explicit event receiver can be consumed by a render system. Picking then remains available while the simulation is stopped.
