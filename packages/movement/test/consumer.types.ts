import { createWorld } from '@forge-ecs/core';
import {
    createFreeMovementSystem,
    createMovementFeature,
    FreeMovementTag,
    Position,
    PreviousPosition,
    PreviousRotation,
    Rotation,
    Velocity,
} from '@forge-ecs/movement';

const world = createWorld();

world.features.add(createMovementFeature({ order: 20 }));
world.systems.addUpdate(createFreeMovementSystem());
const entity = world.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(PreviousPosition, { x: 0, y: 0 })
    .set(Rotation, { angle: 0 })
    .set(PreviousRotation, { angle: 0 })
    .set(Velocity, { x: 1, y: 0 })
    .setTag(FreeMovementTag);

// @ts-expect-error Position has only x and y fields.
entity.set(Position, { x: 0, y: 0, z: 0 });
// @ts-expect-error Rotation angle is a number.
entity.set(Rotation, { angle: 'north' });

void entity;
