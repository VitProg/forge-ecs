import { createWorld } from '@forge-ecs/core';
import {
    createMovementFeature,
    FreeMovementTag,
    Position,
    PreviousPosition,
    Rotation,
    Velocity,
} from '@forge-ecs/movement';

const firstWorld = createWorld();
const secondWorld = createWorld();

firstWorld.features.add(createMovementFeature());
secondWorld.features.add(createMovementFeature());
firstWorld.initialize();
secondWorld.initialize();

const mover = firstWorld.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(PreviousPosition, { x: 0, y: 0 })
    .set(Rotation, { angle: 0 })
    .set(Velocity, { x: 3, y: 4 })
    .setTag(FreeMovementTag);
const stopped = firstWorld.newEntity()
    .set(Position, { x: 10, y: 10 })
    .set(Velocity, { x: 10, y: 0 });
const isolated = secondWorld.newEntity()
    .set(Position, { x: 100, y: 100 })
    .set(Velocity, { x: 1, y: 0 })
    .setTag(FreeMovementTag);

firstWorld.update(0.5);
secondWorld.update(1);

if (mover.read(Position).x !== 1.5 || mover.read(Position).y !== 2) {
    throw new Error('Free movement did not apply velocity and dt.');
}

if (mover.read(PreviousPosition).x !== 0 || stopped.read(Position).x !== 10) {
    throw new Error('History or opt-in movement behavior failed.');
}

if (
    isolated.read(Position).x !== 101 ||
    Math.abs(mover.read(Rotation).angle - Math.atan2(4, 3)) > 1e-6
) {
    throw new Error('Independent world or velocity orientation behavior failed.');
}

console.log('movement: free movement, opt-in, history, orientation, isolated worlds');
firstWorld.dispose();
secondWorld.dispose();
