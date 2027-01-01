# @forge-ecs/pixi

[Changelog](CHANGELOG.md)

Version 0.2.1 of `@forge-ecs/pixi` connects ForgeECS 0.5 entities to PixiJS 8 `Container` and `Sprite` roots. Give an entity a factory descriptor, and the feature creates its display root, synchronizes its transform and visibility, forwards pointer-selection requests, and cleans it up with the entity lifecycle. It also exposes a runtime rendering context for optional diagnostic integrations.

## Install

```sh
pnpm add @forge-ecs/core@^0.5 @forge-ecs/pixi@^0.2 pixi.js@^8
```

## A view in a few steps

Create a Pixi application and a world, then add `createPixiFeature` before initializing the world. The feature binds its entities to the chosen parent container and reads the standard 2D transform shape from ECS components.

```ts
import { component, createWorld } from '@forge-ecs/core';
import { Application, Sprite, Texture } from 'pixi.js';
import { createPixiFeature, setPixiVisual } from '@forge-ecs/pixi';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const app = new Application();
const world = createWorld();

await app.init({ background: '#18202b' });
document.body.appendChild(app.canvas);

world.features.add(createPixiFeature({ parent: app.stage, position: Position }));
world.initialize();

const entity = world.newEntity()
    .set(Position, { x: 120, y: 80 });

setPixiVisual(entity, () => {
    const sprite = new Sprite(Texture.WHITE);

    sprite.anchor.set(0.5);
    sprite.width = 48;
    sprite.height = 48;

    return sprite;
});

app.ticker.add((ticker) => {
    const dt = ticker.deltaMS / 1000;

    world.update(dt);
    world.render(dt);
});

window.addEventListener('beforeunload', () => {
    world.dispose();
    app.destroy();
});
```

The example's `PixiVisual` descriptor is a factory recipe. `PixiView` holds the live root created from that recipe. Each entity must get its own unattached root, while a shared texture such as `Texture.WHITE` can be reused. `PixiVisible` optionally controls drawing and defaults to visible when absent.

`position` must provide numeric `x` and `y`. Optional `rotation` reads `angle` in radians, and optional `scale` reads `x` and `y`. Missing or invalid position data hides that root during synchronization. Use `readTransform` when your component layout does not match these standard shapes. View creation and synchronization run in `world.render(dt)` by default.

## Pointer selection

Picking is enabled by default. A direct entity root sends `PixiSelectionRequest` with an exact `EntityGID`. The default gesture is `pointerdown`. To require a tap, pass `selection: { gesture: { mode: 'tap' } }`. A tap requires the same pointer to go down and up within the default 5 CSS-pixel movement threshold. Cancellation, release outside the root, and a drag suppress the request.

For background clearing, pass an explicit interactive object as `selection.backgroundTarget`. Its own gesture sends `PixiSelectionClearRequest` with an empty payload. The adapter does not change `eventMode` or `hitArea`, and a bubbled child event does not clear selection. The application resolves selection requests, owns its selected state, and handles clear requests. `picking: false` disables both kinds of requests.

## Lifecycle and ownership

Deleting `PixiView`, destroying its entity, calling `world.reset()`, or disposing the world releases the root and unregisters its pointer listeners. The parent container and shared assets remain application-owned. Default cleanup destroys the root and children while preserving shared textures and texture sources. Pass a third `destroy` callback to `setPixiVisual` when the entity-specific model owns extra resources.

Factories and Pixi roots are runtime objects, so snapshots do not restore them automatically. For save/load, store an application-owned stable prefab ID, remove `PixiView` and `PixiVisual` before saving, then resolve that ID and call `setPixiVisual` after loading.

## API at a glance

- `createPixiFeature` adds typed transform binding and view lifecycle systems. Use `position`, optional `rotation` and `scale`, or the explicit `readTransform` mode.
- `PixiVisual`, `PixiView` and `PixiVisible` describe a factory, its live root and optional visibility.
- `setPixiVisual` installs an entity's factory. `destroyPixiView` explicitly removes its live view.
- `PixiSelectionRequest` and `PixiSelectionClearRequest` are requests. They do not own application selection state.
- `createPixiCreateSystem` and `createPixiSyncSystem` are available for custom scheduling.
- `createPointerSelectionGesture` is exported from `@forge-ecs/pixi/pointer-selection`.

## Rendering context integration

`createPixiFeature` registers the world-owned runtime resource `PixiRenderContexts`. Each `PixiRenderContext` describes a 2D feature's parent, transform reader, live-root lookup and enumeration, and optional PixiJS `renderer` and application-owned `focusBounds(bounds)` callback. Pass `renderer` or `focusBounds` in the feature options when a diagnostic integration needs them. The callback receives `{ x, y, width, height }`. The adapter does not own the camera or framing behavior. `FORGE_RENDER_CONTEXTS` is a shared symbol marker used to discover rendering contexts across adapters. Contexts are runtime-only and become inactive when the owning resource is deleted.

For the complete walkthrough, event-handling example and full export reference, read the [PixiJS 2D guide](https://forge-ecs.vikbite.eu/pixi). See the [browser example source](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/examples/browser/main.ts).
