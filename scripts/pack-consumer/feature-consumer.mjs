import assert from 'node:assert/strict';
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

const stage = new Container();
const stage3D = new Container3D();
const world = createWorld();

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

const pathEntity = world.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(Rotation, { angle: 0 })
    .set(CrowdBody, { radius: 0.25, personalClearance: 0.1, priority: 1 });
const path = preparePath([{ kind: 'line', start: { x: 0, y: 0 }, end: { x: 2, y: 0 } }]);

followPath(pathEntity, path, { speed: 1 });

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
const pixiEntity = world.newEntity()
    .set(Position, { x: 4, y: 5 });
const root2D = new Container();

setPixiVisual(pixiEntity, () => {
    return root2D;
});
const pixi3DEntity = world.newEntity()
    .set(Position, { x: 6, y: 7 });
const root3D = new Container3D();

setPixi3DVisual(pixi3DEntity, () => {
    return root3D;
});

world.update(1);
assert.equal(pathEntity.read(Position).x, 1);
assert.equal(root2D.parent, stage);
assert.equal(root3D.parent, stage3D);

spatial.update(pathEntity);
crowd.sync([pathEntity]);
assert.equal(spatial.queryRadius({ x: 1, y: 0 }, 0)[0], pathEntity);
const resolvedX = crowd.resolve(pathEntity, {
    desiredMovement: { x: 0.1, y: 0 },
    maxLateralAdjustment: 0,
}).movement.x;

assert.ok(Math.abs(resolvedX - 0.1) < 1e-12);

pixiEntity.destroy();
pixi3DEntity.destroy();
assert.equal(root2D.parent, null);
assert.equal(root3D.parent, null);

crowd.dispose();
spatial.dispose();
world.dispose();
