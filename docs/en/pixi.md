# PixiJS 2D views for ForgeECS

[Changelog](changelog/pixi.md)

`@forge-ecs/pixi` connects ForgeECS entities to PixiJS 8 `Container` and `Sprite` roots. It creates one root for each entity that has a `PixiVisual`, keeps its transform and visibility in sync with ECS data, forwards pointer-selection requests, and releases the root with the entity's lifecycle.

Install the package with its peers from the workspace root:

```sh
pnpm add @forge-ecs/core@^0.5 @forge-ecs/pixi@^0.2 pixi.js@^8
```

## The three pieces of an entity view

An entity stores a `PixiVisual` descriptor. Its `create` callback makes a fresh, unattached display root for that entity. The feature later stores the live root and its cleanup callback in `PixiView`. The optional `PixiVisible` component controls whether the root is drawn. If `PixiVisible` is absent, the root is visible.

This division matters because a factory is a recipe, while `PixiView.root` is a runtime object owned by one entity. Do not return the same root from two factories. Shared textures may be reused, but the display root must be unique. The feature owns and destroys the root. The application owns the Pixi `Application`, stage, shared textures, and its own selection state.

## Complete example

This example creates a Pixi application, registers a position binding and selection tag, adds a sprite entity, selects sprites with a tap, and clears selection by tapping the stage background.

```ts
import { all, component, createFeature, createWorld, tag } from '@forge-ecs/core';
import { Application, Sprite, Texture } from 'pixi.js';
import {
    createPixiFeature,
    PixiSelectionClearRequest,
    PixiSelectionRequest,
    PixiVisible,
    setPixiVisual,
} from '@forge-ecs/pixi';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Selected = tag({ name: 'Selected' });
const app = new Application();
const world = createWorld();
const host = document.querySelector<HTMLElement>('#canvas');

if (!host) {
    throw new Error('Missing #canvas host element.');
}

await app.init({ resizeTo: host, background: '#18202b' });
host.appendChild(app.canvas);

// Pixi needs an interactive stage with a defined background hit area.
app.stage.eventMode = 'static';
app.stage.hitArea = app.screen;

world.features.add(
    createFeature({
        registerTypes(ecs) {
            ecs.types.tag(Selected);
        },
    }),
);
world.features.add(
    createPixiFeature({
        parent: app.stage,
        position: Position,
        selection: {
            gesture: { mode: 'tap', movementThresholdPx: 5 },
            backgroundTarget: app.stage,
        },
    }),
);

function clearSelection() {
    world.query(all(Selected))
        .forEach((entity) => {
            return entity.delete(Selected);
        });
}

world.systems.addEventReceiver(PixiSelectionRequest, (request, ecs) => {
    clearSelection();
    const target = ecs.resolve(request.target);

    target?.setTag(Selected);
});
world.systems.addEventReceiver(PixiSelectionClearRequest, () => {
    clearSelection();
});

world.initialize();

const marker = world.newEntity()
    .set(Position, { x: 160, y: 120 });

setPixiVisual(marker, () => {
    const sprite = new Sprite(Texture.WHITE);

    sprite.anchor.set(0.5);
    sprite.width = 48;
    sprite.height = 48;
    sprite.tint = 0x66ccff;

    return sprite;
});
marker.set(PixiVisible, { visible: true });

app.ticker.add((ticker) => {
    const dt = Math.min(ticker.deltaMS / 1000, 0.05);

    world.update(dt);
    world.render(dt);
});

// Entity destruction releases its Pixi root. World disposal also removes
// background listeners. The application itself remains application-owned.
window.addEventListener('beforeunload', () => {
    marker.destroy();
    world.dispose();
    app.destroy();
});
```

The example assumes an HTML element such as `<div id="canvas"></div>`. The stage's interactive mode and hit area make the background a real pointer target. `backgroundTarget` names that target, and the adapter does not modify it for you.

## What happens each frame

1. Add `createPixiFeature` to the world before `world.initialize()`.
2. Set `PixiVisual` on an entity. On the next render pass the feature calls its factory, attaches the returned root to `parent`, and stores that exact root in `PixiView`.
3. Call `world.update(dt)` for simulation work and `world.render(dt)` for view creation and synchronization. The feature uses the render phase by default.
4. The feature reads ECS transforms and applies them to existing roots. Use `world.render(0)` after initialization when you want roots created without advancing simulation time.
5. Destroy the entity or remove `PixiView` to release its root and listeners.

With typed bindings, `position` is required and must expose finite numeric `x` and `y`. Optional `rotation` reads a numeric `angle` in radians. Optional `scale` reads numeric `x` and `y`. These bindings work with ordinary components and numeric components. If position is missing or invalid, the view is hidden for that sync. `PixiVisible` can also explicitly set visibility. If your data uses a different shape, use `readTransform(entity)` and return `{ x, y, rotation?, scale? }` or `undefined`.

## Selection belongs to the application

Picking is enabled by default. A direct entity root sends `PixiSelectionRequest` with an exact `EntityGID`. The default gesture is `pointerdown`. Set `selection.gesture` to `{ mode: 'tap' }` to require a matching pointer-up. The default movement threshold is 5 CSS pixels. A cancelled gesture, a release outside the root, or movement beyond the threshold produces no request. `picking: false` disables both entity and background requests.

To clear selection, supply an interactive Pixi object as `selection.backgroundTarget`. Its own pointer gesture sends the separate `PixiSelectionClearRequest`, whose payload is empty. The adapter does not set the target's `eventMode` or `hitArea`. A pointer event bubbled from a child does not clear selection because the event target is still that child.

Both events are requests. They do not select, deselect, or retain ECS entities. Resolve `request.target` against the current world, update an application-owned component or state, and handle the clear event separately. For paused games, consume the request in an event receiver or a phase that continues while paused.

## Ownership and cleanup

The factory must return a root that has no parent. The feature attaches it and records it in `PixiView`. Deleting `PixiView`, destroying its entity, calling `world.reset()`, or disposing the world releases the root and unregisters its pointer listeners. The parent container remains owned by the application.

Default cleanup destroys the root and its children while preserving shared textures and texture sources. If a root owns extra per-instance resources, pass a `destroy` callback to `setPixiVisual`. Keep shared textures and other shared assets under their existing owner. Factories that can fail after allocating part of a display tree can call `scope.track(root, cleanup)` so the feature can release tracked roots if creation throws.

Factories and Pixi objects are runtime values. They are not restored automatically from snapshots. For save/load, store an application-owned stable prefab ID, remove `PixiView` and `PixiVisual` before saving, then resolve the ID and call `setPixiVisual` after loading. The feature creates the new root on a later render pass.

## Common mistakes

- Returning one shared `Container` or `Sprite` from multiple entities. Every entity needs its own root.
- Returning a root that already has a parent. The factory must return an unattached root.
- Expecting a clear request without setting `selection.backgroundTarget`, or without making that target interactive and giving it a hit area.
- Expecting the adapter to update a `Selected` component. It only sends events; selection state belongs to the application.
- Registering a tag or other component in application code without declaring it through a feature before initialization.
- Calling only `world.update(dt)`. The default view systems run in `world.render(dt)`.
- Treating `PixiVisual` as a serializable model. It contains runtime callbacks; snapshots need an application-owned ID and a rebind step.

## Rendering context integration (0.2.1)

`createPixiFeature` can publish the active 2D view context for optional diagnostic integrations. Pass the PixiJS `renderer` when an integration needs canvas information. Pass `focusBounds(bounds)` when the application wants to delegate an explicit framing request to its own camera or viewport controller. The adapter does not create or control a camera.

The world resource `PixiRenderContexts` contains runtime-only `PixiRenderContext` values. A context describes its parent container, transform reader, optional renderer and focus callback, and functions for finding or enumerating live entity roots. `FORGE_RENDER_CONTEXTS` is a shared symbol marker for integrations that discover rendering contexts across adapters. Contexts are not snapshot data and become inactive when the owning resource is deleted. This is an optional observation and coordinate-mapping surface; the regular feature still creates and synchronizes the views.

## Public API

| Export                                                             | Purpose                                                                                                                                                                    |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createPixiFeature(options)`                                       | Registers the view components, selection events, and create/sync systems. Options use typed `position`/`rotation`/`scale` bindings or the explicit `readTransform` reader. |
| `PixiVisual`, `PixiView`, `PixiVisible`                            | Components for factory data, the live entity-owned root, and optional visibility.                                                                                          |
| `setPixiVisual(entity, create, destroy?)`                          | Sets an entity's model factory and optional per-instance cleanup callback.                                                                                                 |
| `destroyPixiView(entity)`                                          | Removes a view through its normal cleanup path.                                                                                                                            |
| `PixiSelectionRequest`, `PixiSelectionClearRequest`                | Event descriptors for selecting an exact entity GID and clearing application-owned selection.                                                                              |
| `createPixiCreateSystem`, `createPixiSyncSystem`                   | Lower-level system factories for a custom ECS schedule.                                                                                                                    |
| `createPointerSelectionGesture`                                    | Shared gesture helper exported from `@forge-ecs/pixi/pointer-selection`.                                                                                                   |
| `PixiRenderContexts`, `PixiRenderContext`, `FORGE_RENDER_CONTEXTS` | Optional runtime context resource, its 2D context type, and the shared discovery marker.                                                                                   |

Additional exported types include `PixiFeatureOptions`, `PixiFeatureBaseOptions`, `PixiSelectionOptions`, `PixiVisualData`, `PixiViewData`, `PixiVisibleData`, `PixiSelectionRequestData`, `PixiSelectionClearRequestData`, `PixiTransform`, `PixiPosition2D`, `PixiRotation2D`, `PixiScale2D`, `PixiRenderContext`, `PixiCreationScope`, `PixiDisplayObject`, and the pointer-selection types. `Container`, `Sprite`, and `Renderer` are type-only PixiJS exports. See the [package README](https://github.com/VitProg/forge-ecs/tree/main/packages/pixi#readme) and [source declarations](https://github.com/VitProg/forge-ecs/tree/main/packages/pixi/src).

## Browser example

From the workspace root, run `pnpm --filter @forge-ecs/pixi example:browser` and open `http://127.0.0.1:4178`. The browser example demonstrates moving entities, visibility changes, tap selection, background clearing, and deletion. Build it with `pnpm --filter @forge-ecs/pixi example:browser:build`.
