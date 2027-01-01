# Path following

[Changelog](changelog/path-following.md)

Moves an entity along a prepared path made of straight sections and circular arcs. Useful for traffic, rail movement, and objects that must follow turns precisely.

## Install

```sh
pnpm add @forge-ecs/core @forge-ecs/movement @forge-ecs/path-following
```

## Example

```ts
import { createWorld } from '@forge-ecs/core';
import { createMovementFeature, Position, Rotation } from '@forge-ecs/movement';
import {
    createPathFollowingFeature,
    followPath,
    preparePath,
} from '@forge-ecs/path-following';

const ecs = createWorld();

ecs.addFeature(createMovementFeature());
ecs.addFeature(createPathFollowingFeature());
ecs.initialize();
const path = preparePath([
    { kind: 'line', start: { x: 0, y: 0 }, end: { x: 1, y: 0 } },
    {
        kind: 'arc',
        center: { x: 1, y: 1 },
        radius: 1,
        startAngle: -Math.PI / 2,
        sweepAngle: Math.PI / 2,
    },
]);
const actor = ecs.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(Rotation, { angle: 0 });

followPath(actor, path, { speed: 1, maxDistancePerUpdate: 0.1 });
ecs.update(1 / 30);
ecs.dispose();
```

## How it works

preparePath validates continuity, measures lengths, and creates immutable geometry. The executor advances by distance and samples position and direction from the same trajectory. maxDistancePerUpdate limits the permitted step even when speed allows more movement.

## Responsibilities and limits

pausePathFollowing and resumePathFollowing preserve progress; followPath assigns a new path and resets progress. PathArrivalEvent is emitted once per assignment. The package does not search for routes or implement traffic rules. followPath removes FreeMovementTag; a custom pipeline must run the guard before both movement executors.

[Example source](https://github.com/VitProg/forge-ecs/blob/main/packages/path-following/examples/path-following.ts).

## Saving and loading

PathFollowing saves logical path sections, distance, speed, step limit, and pause state. Loading validates and prepares the path again, allowing movement to resume halfway through an arc. A completed path does not emit another arrival after loading. Invalid paths are rejected before the current world is reset.
