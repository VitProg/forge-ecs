import { Container } from 'pixi.js';
import { Container3D } from '@pixi/3d';
import { createWorld } from '@forge-ecs/core';
import { createMovementFeature, Position, Rotation } from '@forge-ecs/movement';
import {
    createPathFollowingFeature,
    followPath,
    preparePath,
} from '@forge-ecs/path-following';
import { CrowdBody, createCrowdResolver, registerCrowdTypes } from '@forge-ecs/crowd';
import { createSpatialIndex } from '@forge-ecs/spatial';
import { createPixiFeature, setPixiVisual } from '@forge-ecs/pixi';
import { createPixi3DFeature, setPixi3DVisual } from '@forge-ecs/pixi-3d';

const world = createWorld();
const stage = new Container();
const stage3D = new Container3D();

world.features
    .add(createMovementFeature())
    .add(createPathFollowingFeature())
    .add(
        createPixiFeature({
            parent: stage,
            phase: 'update',
            readTransform(entity) {
                const position = entity.tryGet(Position);
                const rotation = entity.tryGet(Rotation);

                return position
                    ? { x: position.x, y: position.y, rotation: rotation?.angle }
                    : undefined;
            },
        }),
    )
    .add(
        createPixi3DFeature({
            parent: stage3D,
            phase: 'update',
            readPose(entity) {
                const position = entity.tryGet(Position);

                return position ? { x: position.x, y: position.y } : undefined;
            },
            getAlpha: () => {
                return 1;
            },
            mapPose: (pose) => {
                return { x: pose.x, y: 0, z: pose.y };
            },
        }),
    );
registerCrowdTypes(world);
world.initialize();

const entity = world.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(Rotation, { angle: 0 })
    .set(CrowdBody, { radius: 0.25, personalClearance: 0.1, priority: 1 });

followPath(
    entity,
    preparePath([{ kind: 'line', start: { x: 0, y: 0 }, end: { x: 2, y: 0 } }]),
    { speed: 1 },
);

const spatial = createSpatialIndex(world, {
    position: Position,
    readPosition: (position) => {
        return position;
    },
    cellSize: 1,
});
const crowd = createCrowdResolver(world, {
    cellSize: 1,
    maxBodyRadius: 0.5,
    maxPersonalClearance: 0.25,
});
const view = world.newEntity()
    .set(Position, { x: 3, y: 4 });

setPixiVisual(view, () => {
    return new Container();
});
const view3D = world.newEntity()
    .set(Position, { x: 5, y: 6 });

setPixi3DVisual(view3D, () => {
    return new Container3D();
});
world.update(1);

spatial.update(entity);
crowd.sync([entity]);
const nearby = spatial.queryRadius({ x: 1, y: 0 }, 0);
const bodyRadius: number = entity.read(CrowdBody).radius;
const resolvedX: number = crowd.resolve(entity, {
    desiredMovement: { x: 0.1, y: 0 },
    maxLateralAdjustment: 0,
}).movement.x;

if (nearby[0] !== entity || bodyRadius !== 0.25 || Math.abs(resolvedX - 0.1) >= 1e-12) {
    throw new Error('Packed movement, crowd, and spatial consumer check failed');
}

crowd.dispose();
spatial.dispose();
world.dispose();
