# Movement

[Changelog](changelog/movement.md)

Shared components and systems for moving objects in a two-dimensional plane. Use it for particles, characters, and other entities that move by velocity, independently of a rendering engine.

## Install

```sh
pnpm add @forge-ecs/core @forge-ecs/movement
```

## Example

```ts
import { createWorld } from '@forge-ecs/core';
import {
    createMovementFeature,
    FreeMovementTag,
    Position,
    PreviousPosition,
    Rotation,
    Velocity,
} from '@forge-ecs/movement';

const ecs = createWorld();

ecs.addFeature(createMovementFeature());
ecs.initialize();
const actor = ecs.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(PreviousPosition, { x: 0, y: 0 })
    .set(Rotation, { angle: 0 })
    .set(Velocity, { x: 3, y: 0 })
    .setTag(FreeMovementTag);

ecs.update(0.5);
console.log(actor.read(Position).x);
ecs.dispose();
```

## How it works

Position and Velocity contain x/y; Rotation stores radians. Numeric data uses F32 columns. FreeMovementTag explicitly enables free movement; entities without the tag are left alone. In this example, x becomes 1.5 after half a second.

## Responsibilities and limits

The pipeline captures the previous pose, applies velocity, then updates orientation. createPoseHistorySystem, createFreeMovementSystem, and createVelocityOrientationSystem are also available separately. The application controls the frequency of ecs.update. Path planning, obstacles, and visual interpolation belong to other systems.

[Example source](https://github.com/VitProg/forge-ecs/blob/main/packages/movement/examples/free-movement.ts).

## Saving and loading

The shared pose and velocity components and FreeMovementTag have stable format identifiers and are included in ecs.save(). Resolve entities again after ecs.load(): references created before loading are no longer valid.
