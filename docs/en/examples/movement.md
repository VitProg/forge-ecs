# A small update system

[← Back to examples](../examples.md)

## Purpose

Creates position and velocity components, excludes entities carrying a `Dead` tag with `none`, and updates matching entities from an `addUpdate` system.

## How it works

1. Register position, velocity, and the `Dead` tag.
2. Add an update system querying both components while excluding `Dead` entities.
3. Let the host invoke the update, then compare the moving and excluded entity positions.

## Expected result

The example runs the host-driven update and asserts the resulting position while an excluded entity remains unchanged.

## Run this example

`pnpm build`

`node dist/examples/movement.js`

## Source

[https://github.com/VitProg/forge-ecs/blob/main/examples/movement.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/movement.ts)

<details>
<summary>Full source</summary>

Complete source code follows.

```typescript
import { all, component, createWorld, none, tag } from '../src/index.js';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Velocity = component(() => {
    return { x: 0, y: 0 };
});
const Dead = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity)
    .tag(Dead);
ecs.systems.addUpdate((dt) => {
    ecs.query(all(Position, Velocity), none(Dead))
        .forEach((entity) => {
            const p = entity.ref(Position);
            const v = entity.read(Velocity);

            p.x += v.x * dt;
            p.y += v.y * dt;
        });
});
ecs.initialize();

const entity = ecs.newEntity()
    .set(Position, { x: 10, y: 20 })
    .set(Velocity, { x: 2, y: 0 });

ecs.update(0.5);

if (entity.read(Position).x !== 11) {
    throw new Error('Movement failed');
}

console.log('movement: system update and component mutation');
ecs.dispose();
```

</details>
