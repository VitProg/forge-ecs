# @forge-ecs/movement

[Changelog](CHANGELOG.md)

Numeric 2D movement components and composable systems for ForgeECS. Coordinates use the XY plane. Rotation angles are radians.

```ts
import { createWorld } from '@forge-ecs/core';
import {
    createMovementFeature,
    FreeMovementTag,
    Position,
    Velocity,
} from '@forge-ecs/movement';

const world = createWorld();

world.features.add(createMovementFeature());
world.initialize();
world.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(Velocity, { x: 3, y: 1 })
    .setTag(FreeMovementTag);
world.update(1 / 60);
```

Only entities carrying `FreeMovementTag` receive free movement and velocity-based orientation. Route executors should omit this tag while they own position updates. `createPoseHistorySystem`, `createFreeMovementSystem`, and `createVelocityOrientationSystem` can be installed separately in an application's pipeline. Install history before position mutation, then free movement, then orientation.

The feature registers `Position`, `PreviousPosition`, `Rotation`, `PreviousRotation`, `Velocity`, and `FreeMovementTag`. Numeric fields use F32 storage. Systems keep no mutable global state. A non-positive or non-finite dt does not change the current pose. Zero velocity preserves the current rotation.

All six descriptors have versioned stable IDs and are included in `World.save()` snapshots. F32 component values and free-movement ownership are restored by `World.load()`.

See `examples/free-movement.ts` for an executable headless example with two worlds.
