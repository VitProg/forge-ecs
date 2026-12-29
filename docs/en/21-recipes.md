# Recipes

[Full guide](index.md) · API **0.4.0**

These recipes show how to combine ForgeECS APIs in complete application tasks. Use them when you need a starting pattern for separating detection from structural changes, connecting host loops, or integrating state with events. Each recipe keeps the host in control of when world stages run.

## Detect → event → Apply

The following is a complete working example. A stable detector sends commands, and the next system changes structure.

```ts
// doc-check: detect-apply
import { all, component, createWorld, event } from '@forge-ecs/core';
import type { EntityGID } from '@forge-ecs/core';

const Health = component(() => {
    return { value: 0 };
});
const destroyRequested = event<{ target: EntityGID }>();
const ecs = createWorld();

ecs.types.component(Health);
ecs.systems.addUpdate((_dt, world) => {
    world.query(all(Health))
        .forEachStable((entity) => {
            if (entity.read(Health).value <= 0) {
                world.sendEvent(destroyRequested, { target: entity.gid });
            }
        });
}, 100);
ecs.systems.addEventReceiver(
    destroyRequested,
    (command, world) => {
        const target = world.resolve(command.target);

        target?.destroy();
    },
    200,
);
ecs.initialize();
ecs.newEntity()
    .set(Health, { value: 0 });
ecs.update(1 / 60);

if (ecs.entityCount !== 0) {
    throw Error('Detect/apply');
}

ecs.dispose();
```

If multiple detectors can send the command, repeated destruction should be valid under the domain rules. Resolving a stale gid returns `undefined`. Do not pass a bare numeric ID that could be recycled before Apply.

## Browser host loop

```ts
let previous = performance.now();

function frame(now: number): void {
    const dt = Math.min((now - previous) / 1000, 0.1);

    previous = now;
    ecs.update(dt);
    ecs.late(dt);
    ecs.render(dt);
    requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
```

The `dt` limit here is a policy of the example, not an ECS feature. The host implements its own fixed-step accumulator, pause, lost-focus handling, and rendering. When the application closes, stop the loop and then dispose the world.

## Integrating Pixi or physics

Store the renderer or physics world in a resource, and store handles in components with `onDelete`. Detect/Apply updates logical data, while a render system synchronizes the representation. Pass events or state between features instead of reaching into a global world. The package does not currently include ready-made Pixi, Box2D, or Clipper adapters.

---

[← Storage and memory](20-storage-and-performance.md) · [Contents](index.md) · [Architecture and limits →](22-limits.md)
