import { createWorld } from '@forge-ecs/core';
import {
    createMovementFeature,
    FreeMovementTag,
    Position,
    Rotation,
} from '@forge-ecs/movement';
import {
    createPathFollowingFeature,
    followPath,
    PathFollowing,
    PathMovementTag,
    preparePath,
    samplePath,
} from '@forge-ecs/path-following';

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
const sample = samplePath(path, 1);
const world = createWorld();

world.features.add(createMovementFeature())
    .add(createPathFollowingFeature());
world.initialize();
const entity = world.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(Rotation, { angle: 0 });

followPath(entity, path, { speed: 2, maxDistancePerUpdate: 0.5 });
entity.read(PathFollowing).distance;
entity.has(PathMovementTag);
entity.has(FreeMovementTag);

// @ts-expect-error A section must be a line or an arc.
preparePath([{ kind: 'bezier', points: [] }]);
// @ts-expect-error Path samples require a numeric distance.
samplePath(path, 'one');
// @ts-expect-error Rotation angle is a number.
entity.set(Rotation, { angle: 'east' });

void sample;
