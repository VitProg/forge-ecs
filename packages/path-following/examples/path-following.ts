import { createWorld } from '@forge-ecs/core';
import { createMovementFeature, Position, Rotation } from '@forge-ecs/movement';
import {
    createPathFollowingFeature,
    followPath,
    pausePathFollowing,
    PathArrivalEvent,
    preparePath,
    resumePathFollowing,
} from '@forge-ecs/path-following';

const world = createWorld();

world.features.add(createMovementFeature())
    .add(createPathFollowingFeature());
const arrivals = world.registerEventReceiver(PathArrivalEvent);

world.initialize();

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
const entity = world.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(Rotation, { angle: 0 });

followPath(entity, path, { speed: 1, maxDistancePerUpdate: 0.4 });

world.update(0.5);
const stoppedAt = { ...entity.read(Position) };

pausePathFollowing(entity);
world.update(1);

if (entity.read(Position).x !== stoppedAt.x || entity.read(Position).y !== stoppedAt.y) {
    throw new Error('Paused path following changed position.');
}

resumePathFollowing(entity);

for (let index = 0; index < 20; index += 1) {
    world.update(0.5);
}

let arrivalCount = 0;

arrivals.forEach(() => {
    arrivalCount += 1;
});

if (!entity.read(Position).x || arrivalCount !== 1) {
    throw new Error('The path did not arrive exactly once.');
}

console.log(
    `path-following: line + arc, pause/resume, arrival at ${entity.read(Rotation).angle.toFixed(2)} rad`,
);
arrivals.dispose();
world.dispose();
