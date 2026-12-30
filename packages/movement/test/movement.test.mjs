import assert from 'node:assert/strict';
import test from 'node:test';
import { all, createWorld } from '@forge-ecs/core';
import {
    createFreeMovementSystem,
    createMovementFeature,
    createPoseHistorySystem,
    createVelocityOrientationSystem,
    FreeMovementTag,
    Position,
    PreviousPosition,
    PreviousRotation,
    Rotation,
    Velocity,
} from '@forge-ecs/movement';

function makeWorld() {
    const world = createWorld();

    world.features.add(createMovementFeature());
    world.initialize();

    return world;
}

test('free movement is opt-in and applies finite positive dt', () => {
    const world = makeWorld();
    const active = world.newEntity()
        .set(Position, { x: 2, y: -3 })
        .set(Velocity, { x: 4, y: 2 })
        .setTag(FreeMovementTag);
    const routeOwned = world.newEntity()
        .set(Position, { x: 8, y: 9 })
        .set(Velocity, { x: 4, y: 2 });

    world.update(0.5);
    assert.deepEqual(active.read(Position), { x: 4, y: -2 });
    assert.deepEqual(routeOwned.read(Position), { x: 8, y: 9 });
    world.dispose();
});

test('zero dt leaves position unchanged while history and orientation remain defined', () => {
    const world = makeWorld();
    const entity = world.newEntity()
        .set(Position, { x: 5, y: 6 })
        .set(PreviousPosition, { x: 1, y: 2 })
        .set(Rotation, { angle: 0.25 })
        .set(PreviousRotation, { angle: -1 })
        .set(Velocity, { x: 0, y: 2 })
        .setTag(FreeMovementTag);

    world.update(0);
    assert.deepEqual(entity.read(Position), { x: 5, y: 6 });
    assert.deepEqual(entity.read(PreviousPosition), { x: 5, y: 6 });
    assert.equal(entity.read(Rotation).angle, 0.25);
    assert.equal(entity.read(PreviousRotation).angle, 0.25);
    world.dispose();
});

test('standalone systems compose in order and each world owns independent state', () => {
    const first = createWorld();
    const second = createWorld();

    first.types
        .component(Position)
        .component(PreviousPosition)
        .component(Rotation)
        .component(PreviousRotation)
        .component(Velocity)
        .tag(FreeMovementTag);
    second.types
        .component(Position)
        .component(Velocity)
        .tag(FreeMovementTag);
    first.systems
        .addUpdate(createPoseHistorySystem(), 0)
        .addUpdate(createFreeMovementSystem(), 1)
        .addUpdate(createVelocityOrientationSystem(), 2);
    second.systems.addUpdate(createFreeMovementSystem());
    first.initialize();
    second.initialize();
    const entity = first.newEntity()
        .set(Position, { x: 0, y: 0 })
        .set(PreviousPosition, { x: 0, y: 0 })
        .set(Rotation, { angle: 0 })
        .set(PreviousRotation, { angle: 0 })
        .set(Velocity, { x: 0, y: 2 })
        .setTag(FreeMovementTag);
    const other = second.newEntity()
        .set(Position, { x: 20, y: 20 })
        .set(Velocity, { x: 1, y: 0 })
        .setTag(FreeMovementTag);

    first.update(1);
    second.update(2);
    assert.deepEqual(entity.read(PreviousPosition), { x: 0, y: 0 });
    assert.deepEqual(entity.read(Position), { x: 0, y: 2 });
    assert.ok(Math.abs(entity.read(Rotation).angle - Math.PI / 2) < 1e-6);
    assert.deepEqual(other.read(Position), { x: 22, y: 20 });
    first.dispose();
    second.dispose();
});

test('invalid feature order is rejected', () => {
    assert.throws(() => {
        return createMovementFeature({ order: Number.NaN });
    }, RangeError);
    assert.throws(() => {
        return createMovementFeature({ order: Number.POSITIVE_INFINITY });
    }, RangeError);
    assert.doesNotThrow(() => {
        return createMovementFeature({ order: Number.MAX_VALUE });
    });
});

test('all shared movement components and free ownership survive world save/load', () => {
    const world = makeWorld();
    const entity = world.newEntity()
        .set(Position, { x: 2.5, y: -4 })
        .set(PreviousPosition, { x: 2, y: -5 })
        .set(Rotation, { angle: 1.25 })
        .set(PreviousRotation, { angle: 1 })
        .set(Velocity, { x: 3, y: 4 })
        .setTag(FreeMovementTag);
    const snapshot = JSON.parse(world.save());
    const stableIds = snapshot.entities[0].values.map((entry) => {
        return entry.type;
    });

    assert.deepEqual(
        new Set(stableIds),
        new Set([
            '@forge-ecs/movement/position@1',
            '@forge-ecs/movement/previous-position@1',
            '@forge-ecs/movement/rotation@1',
            '@forge-ecs/movement/previous-rotation@1',
            '@forge-ecs/movement/velocity@1',
            '@forge-ecs/movement/free@1',
        ]),
    );

    world.load(JSON.stringify(snapshot));
    const restored = world
        .query(
            all(
                Position,
                PreviousPosition,
                Rotation,
                PreviousRotation,
                Velocity,
                FreeMovementTag,
            ),
        )
        .first();

    assert.ok(restored);
    assert.deepEqual(restored.read(Position), { x: 2.5, y: -4 });
    assert.deepEqual(restored.read(PreviousPosition), { x: 2, y: -5 });
    assert.deepEqual(restored.read(Rotation), { angle: 1.25 });
    assert.deepEqual(restored.read(PreviousRotation), { angle: 1 });
    assert.deepEqual(restored.read(Velocity), { x: 3, y: 4 });
    world.dispose();
});
