# @forge-ecs/path-following

[Changelog](CHANGELOG.md)

Prepared line and circular-arc paths with distance-based ForgeECS execution. Path geometry is copied and frozen by `preparePath`, so callers can reuse the same prepared path across entities and worlds.

```ts
import { createWorld } from '@forge-ecs/core';
import { createMovementFeature, Position, Rotation } from '@forge-ecs/movement';
import {
    createPathFollowingFeature,
    followPath,
    preparePath,
} from '@forge-ecs/path-following';

const world = createWorld();

world.features.add(createMovementFeature())
    .add(createPathFollowingFeature());
world.initialize();

const route = preparePath([
    { kind: 'line', start: { x: 0, y: 0 }, end: { x: 1, y: 0 } },
    {
        kind: 'arc',
        center: { x: 1, y: 1 },
        radius: 1,
        startAngle: -Math.PI / 2,
        sweepAngle: Math.PI / 2,
    },
]);
const vehicle = world.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(Rotation, { angle: 0 });

followPath(vehicle, route, { speed: 2, maxDistancePerUpdate: 0.5 });
world.update(1 / 60);
```

Angles use radians in the XY plane. Arc sweep may be positive or negative. Consecutive sections must meet within a small absolute tolerance adjusted for floating-point precision. `samplePath` clamps distance and returns a position with a unit forward tangent. Empty and zero-length paths keep the current pose and emit one arrival event on the next positive-dt update.

`PathFollowing` stores the prepared path, current distance, speed, per-update distance ceiling, pause state, and arrival state. `followPath` replaces a path and resets progress. `pausePathFollowing` and `resumePathFollowing` preserve progress. `setPathDistanceLimit` changes the per-update ceiling. The executor advances by the minimum of `speed * dt`, the ceiling, and remaining path distance, and consumes any number of sections in one update. `PathArrivalEvent` is emitted once for each assignment.

`PathFollowing` and `PathMovementTag` have versioned stable IDs. Snapshots store logical line/arc geometry and movement state. An unlimited per-update distance is encoded as `null` because JSON does not preserve `Infinity`. Loading validates the payload and calls `preparePath` to restore immutable measured geometry. An already-arrived path remains arrived after load and does not emit another arrival event. Invalid codec data is rejected before the current world is reset.

The path feature registers only `PathFollowing` and `PathMovementTag`. Register `createMovementFeature` separately because the path executor writes the shared `Position` and `Rotation` components. `followPath` removes `FreeMovementTag` before claiming path ownership. Do not manually attach both ownership tags. The feature registers a guard at Number.MIN_SAFE_INTEGER so a manually double-tagged entity fails before the default movement executor. A custom pipeline must install `createPathMovementGuardSystem` before both movement executors. A thrown guard cannot roll back systems that an application deliberately scheduled before it.

See `examples/path-following.ts` for an executable line-and-arc example with pause and resume.
