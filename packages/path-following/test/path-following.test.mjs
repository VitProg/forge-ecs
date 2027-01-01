import assert from 'node:assert/strict';
import test from 'node:test';
import { all, createWorld } from '@forge-ecs/core';
import {
    createMovementFeature,
    FreeMovementTag,
    Position,
    Rotation,
} from '@forge-ecs/movement';
import {
    createPathFollowingFeature,
    advancePath,
    followPath,
    pausePathFollowing,
    PathArrivalEvent,
    PathFollowing,
    PathMovementTag,
    preparePath,
    resumePathFollowing,
    samplePath,
    setPathDistanceLimit,
} from '@forge-ecs/path-following';

function makeWorld() {
    const world = createWorld();

    world.features.add(createMovementFeature())
        .add(createPathFollowingFeature());
    world.initialize();

    return world;
}

function makeEntity(world, x = 0, y = 0) {
    return (
        world.newEntity()
            .set(Position, { x, y })
            .set(Rotation, { angle: 0 })
    );
}

test('prepared line and arc paths sample by distance and expose a unit tangent', () => {
    const input = [
        { kind: 'line', start: { x: 0, y: 0 }, end: { x: 1, y: 0 } },
        {
            kind: 'arc',
            center: { x: 1, y: 1 },
            radius: 1,
            startAngle: -Math.PI / 2,
            sweepAngle: Math.PI / 2,
        },
    ];
    const path = preparePath(input);
    const arcStart = samplePath(path, 1);
    const halfway = samplePath(path, 1 + Math.PI / 4);
    const end = samplePath(path, Number.MAX_VALUE);

    assert.ok(Math.abs(path.length - (1 + Math.PI / 2)) < 1e-12);
    assert.deepEqual(arcStart?.position, { x: 1, y: 0 });
    assert.ok(Math.abs(halfway.position.x - (1 + Math.SQRT1_2)) < 1e-12);
    assert.ok(Math.abs(halfway.position.y - (1 - Math.SQRT1_2)) < 1e-12);
    assert.ok(Math.abs(Math.hypot(halfway.tangent.x, halfway.tangent.y) - 1) < 1e-12);
    assert.ok(Math.abs(end.position.x - 2) < 1e-12);
    assert.ok(Math.abs(end.position.y - 1) < 1e-12);
    assert.ok(Object.isFrozen(path) && Object.isFrozen(path.sections));
    input[0].end.x = 50;
    assert.equal(samplePath(path, 0.5).position.x, 0.5);
});

test('empty and zero-length sections stay still and emit arrival once', () => {
    const world = makeWorld();
    const arrivals = world.registerEventReceiver(PathArrivalEvent);
    const emptyEntity = makeEntity(world, 4, 5);
    const zeroEntity = makeEntity(world, -3, 2);

    followPath(emptyEntity, preparePath([]), { speed: 1 });
    followPath(
        zeroEntity,
        preparePath([
            { kind: 'line', start: { x: 0, y: 0 }, end: { x: 0, y: 0 } },
            {
                kind: 'arc',
                center: { x: 0, y: 0 },
                radius: 0,
                startAngle: 0,
                sweepAngle: 2,
            },
        ]),
        { speed: 10 },
    );

    world.update(0);
    assert.equal(emptyEntity.read(PathFollowing).arrived, false);
    assert.equal(zeroEntity.read(PathFollowing).arrived, false);
    world.update(0.1);
    world.update(1);

    let count = 0;

    arrivals.forEach(({ value }) => {
        count += 1;
        assert.ok(value.entity === emptyEntity || value.entity === zeroEntity);
    });
    assert.equal(count, 2);
    assert.deepEqual(emptyEntity.read(Position), { x: 4, y: 5 });
    assert.deepEqual(zeroEntity.read(Position), { x: -3, y: 2 });
    arrivals.dispose();
    world.dispose();
});

test('advancePath matches system execution and supports bounded direct advancement', () => {
    const systemWorld = makeWorld();
    const directWorld = makeWorld();
    const path = preparePath([
        { kind: 'line', start: { x: 0, y: 0 }, end: { x: 1, y: 0 } },
        { kind: 'line', start: { x: 1, y: 0 }, end: { x: 1, y: 1 } },
    ]);
    const systemEntity = makeEntity(systemWorld);
    const directEntity = makeEntity(directWorld);

    followPath(systemEntity, path, { speed: 2, maxDistancePerUpdate: 0.4 });
    followPath(directEntity, path, { speed: 2, maxDistancePerUpdate: 0.4 });
    systemWorld.update(0.25);
    advancePath(directWorld, directEntity, 0.25);

    assert.equal(
        directEntity.read(PathFollowing).distance,
        systemEntity.read(PathFollowing).distance,
    );
    assert.deepEqual(directEntity.read(Position), systemEntity.read(Position));
    assert.deepEqual(directEntity.read(Rotation), systemEntity.read(Rotation));

    advancePath(directWorld, directEntity, 1, 0.1);
    assert.equal(directEntity.read(PathFollowing).distance, 0.5);
});

test('advancePath checks world ownership, pause, movement ownership, and one-shot arrival', () => {
    const world = makeWorld();
    const otherWorld = makeWorld();
    const arrivals = world.registerEventReceiver(PathArrivalEvent);
    const entity = makeEntity(world);
    const foreignEntity = makeEntity(otherWorld);
    const path = preparePath([
        { kind: 'line', start: { x: 0, y: 0 }, end: { x: 1, y: 0 } },
    ]);

    followPath(entity, path, { speed: 2, maxDistancePerUpdate: 0.3 });
    followPath(foreignEntity, path, { speed: 2 });
    assert.throws(() => {
        advancePath(world, foreignEntity, 1);
    }, /supplied world/);

    pausePathFollowing(entity);
    advancePath(world, entity, 1, 0.2);
    assert.equal(entity.read(PathFollowing).distance, 0);
    resumePathFollowing(entity);

    entity.setTag(FreeMovementTag);
    assert.throws(() => {
        advancePath(world, entity, 1);
    }, /both FreeMovementTag and PathMovementTag/);
    entity.delete(FreeMovementTag);

    advancePath(world, entity, 1, 0.2);
    assert.equal(entity.read(PathFollowing).distance, 0.2);
    advancePath(world, entity, 1, 0.8);
    assert.equal(entity.read(PathFollowing).distance, 0.5);
    setPathDistanceLimit(entity, 1);
    advancePath(world, entity, 1, 0.8);
    advancePath(world, entity, 1, 0.8);

    assert.equal(entity.read(PathFollowing).distance, 1);
    let count = 0;

    arrivals.forEach(() => {
        count += 1;
    });

    assert.equal(count, 1);
});

test('one update consumes distance across multiple sections and uses path tangent', () => {
    const world = makeWorld();
    const entity = makeEntity(world);
    const path = preparePath([
        { kind: 'line', start: { x: 0, y: 0 }, end: { x: 1, y: 0 } },
        {
            kind: 'arc',
            center: { x: 1, y: 1 },
            radius: 1,
            startAngle: -Math.PI / 2,
            sweepAngle: Math.PI / 2,
        },
        { kind: 'line', start: { x: 2, y: 1 }, end: { x: 2, y: 2 } },
    ]);

    followPath(entity, path, { speed: 5 });

    world.update(0.5);
    const sample = samplePath(path, 2.5);

    assert.ok(Math.abs(entity.read(Position).x - sample.position.x) < 1e-6);
    assert.ok(Math.abs(entity.read(Position).y - sample.position.y) < 1e-6);
    assert.ok(
        Math.abs(
            entity.read(Rotation).angle - Math.atan2(sample.tangent.y, sample.tangent.x),
        ) < 1e-6,
    );
    assert.equal(entity.read(PathFollowing).distance, 2.5);
    world.dispose();
});

test('per-update limit, pause, and resume preserve progress', () => {
    const world = makeWorld();
    const entity = makeEntity(world);
    const path = preparePath([
        { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
    ]);

    followPath(entity, path, { speed: 10, maxDistancePerUpdate: 1 });

    world.update(1);
    assert.equal(entity.read(PathFollowing).distance, 1);
    pausePathFollowing(entity);
    world.update(1);
    assert.equal(entity.read(PathFollowing).distance, 1);
    resumePathFollowing(entity);
    setPathDistanceLimit(entity, 2);
    world.update(1);
    assert.equal(entity.read(PathFollowing).distance, 3);
    world.dispose();
});

test('path replacement resets progress and emits one arrival for the replacement', () => {
    const world = makeWorld();
    const arrivals = world.registerEventReceiver(PathArrivalEvent);
    const entity = makeEntity(world);

    followPath(
        entity,
        preparePath([{ kind: 'line', start: { x: 0, y: 0 }, end: { x: 2, y: 0 } }]),
        {
            speed: 1,
        },
    );
    world.update(0.5);
    assert.equal(entity.read(PathFollowing).distance, 0.5);

    const replacement = preparePath([
        { kind: 'line', start: { x: 0.5, y: 0 }, end: { x: 0.5, y: 1 } },
    ]);

    followPath(entity, replacement, { speed: 10 });
    world.update(1);
    world.update(1);

    let count = 0;

    arrivals.forEach(({ value }) => {
        count += 1;
        assert.equal(value.path, replacement);
        assert.equal(value.entity, entity);
    });
    assert.equal(count, 1);
    assert.equal(entity.read(PathFollowing).distance, replacement.length);
    assert.equal(entity.read(PathFollowing).arrived, true);
    arrivals.dispose();
    world.dispose();
});

test('followPath clears free ownership, while a manually double-tagged entity is guarded first', () => {
    const world = makeWorld();
    const entity = makeEntity(world);

    entity.setTag(FreeMovementTag);
    followPath(
        entity,
        preparePath([{ kind: 'line', start: { x: 0, y: 0 }, end: { x: 1, y: 0 } }]),
        {
            speed: 1,
        },
    );
    assert.equal(entity.has(FreeMovementTag), false);
    assert.equal(entity.has(PathMovementTag), true);
    entity.setTag(FreeMovementTag);
    const before = entity.read(Position);

    assert.throws(() => {
        return world.update(1);
    }, /both FreeMovementTag and PathMovementTag/);
    assert.deepEqual(entity.read(Position), before);
    world.dispose();
});

test('two worlds keep path execution independent', () => {
    const first = makeWorld();
    const second = makeWorld();
    const path = preparePath([
        { kind: 'line', start: { x: 0, y: 0 }, end: { x: 5, y: 0 } },
    ]);
    const secondPath = preparePath([
        { kind: 'line', start: { x: 100, y: 0 }, end: { x: 105, y: 0 } },
    ]);
    const firstEntity = makeEntity(first);
    const secondEntity = makeEntity(second, 100, 0);

    followPath(firstEntity, path, { speed: 1 });
    followPath(secondEntity, secondPath, { speed: 2 });

    first.update(1);
    second.update(1);
    assert.equal(firstEntity.read(PathFollowing).distance, 1);
    assert.equal(secondEntity.read(PathFollowing).distance, 2);
    assert.equal(firstEntity.read(Position).x, 1);
    assert.equal(secondEntity.read(Position).x, 102);
    first.dispose();
    second.dispose();
});

test('invalid length, disconnected sections, and invalid speed are rejected', () => {
    assert.throws(() => {
        return preparePath([
            { kind: 'line', start: { x: 0, y: 0 }, end: { x: Number.NaN, y: 0 } },
        ]);
    }, TypeError);
    assert.throws(() => {
        return preparePath([
            { kind: 'line', start: { x: 0, y: 0 }, end: { x: 1, y: 0 } },
            { kind: 'line', start: { x: 2, y: 0 }, end: { x: 3, y: 0 } },
        ]);
    }, RangeError);
    assert.throws(() => {
        return preparePath([
            {
                kind: 'line',
                start: { x: 1e12, y: 0 },
                end: { x: 1e12 + 1, y: 0 },
            },
            {
                kind: 'line',
                start: { x: 1e12 + 1.1, y: 0 },
                end: { x: 1e12 + 2, y: 0 },
            },
        ]);
    }, RangeError);
    const world = makeWorld();
    const entity = makeEntity(world);

    assert.throws(() => {
        return followPath(
            entity,
            preparePath([{ kind: 'line', start: { x: 0, y: 0 }, end: { x: 1, y: 0 } }]),
            { speed: -1 },
        );
    }, RangeError);
    world.dispose();
});

test('save/load restores a frozen logical path and resumes in the middle of an arc', () => {
    const world = makeWorld();
    const arrivals = world.registerEventReceiver(PathArrivalEvent);
    const entity = makeEntity(world);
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

    followPath(entity, path, {
        speed: 1,
        maxDistancePerUpdate: 2,
    });
    world.update(1.25);
    pausePathFollowing(entity);

    const snapshot = JSON.parse(world.save());
    const savedFollowing = findSavedValue(
        snapshot,
        '@forge-ecs/path-following/path-following@1',
    );

    assert.equal(savedFollowing.maxDistancePerUpdate, 2);
    assert.equal(savedFollowing.paused, true);
    assert.equal(savedFollowing.path[1].kind, 'arc');
    assert.equal('cumulativeStart' in savedFollowing.path[1], false);

    world.load(JSON.stringify(snapshot));
    const restored = world
        .query(all(Position, Rotation, PathFollowing, PathMovementTag))
        .first();

    assert.ok(restored);
    const restoredState = restored.read(PathFollowing);

    assert.equal(restoredState.distance, 1.25);
    assert.equal(restoredState.speed, 1);
    assert.equal(restoredState.paused, true);
    assert.equal(restoredState.maxDistancePerUpdate, 2);
    assert.equal(restoredState.path.length, path.length);
    assert.ok(Object.isFrozen(restoredState.path));
    assert.ok(Object.isFrozen(restoredState.path.sections));
    assert.ok(
        Math.abs(restored.read(Position).x - samplePath(path, 1.25).position.x) < 1e-6,
    );
    assert.ok(
        Math.abs(restored.read(Position).y - samplePath(path, 1.25).position.y) < 1e-6,
    );

    world.update(0.25);
    assert.equal(restored.read(PathFollowing).distance, 1.25);
    resumePathFollowing(restored);
    world.update(0.25);
    const expected = samplePath(restoredState.path, 1.5);

    assert.ok(Math.abs(restored.read(Position).x - expected.position.x) < 1e-6);
    assert.ok(Math.abs(restored.read(Position).y - expected.position.y) < 1e-6);

    let arrivalCount = 0;

    world.update(5);
    arrivals.forEach(() => {
        arrivalCount += 1;
    });
    assert.equal(arrivalCount, 1);
    arrivals.dispose();
    world.dispose();
});

test('arrived state stays arrived after load without a duplicate event', () => {
    const world = makeWorld();
    const arrivals = world.registerEventReceiver(PathArrivalEvent);
    const entity = makeEntity(world);

    followPath(
        entity,
        preparePath([{ kind: 'line', start: { x: 0, y: 0 }, end: { x: 0.25, y: 0 } }]),
        { speed: 1 },
    );
    world.update(1);
    let initialArrivalCount = 0;

    arrivals.forEach(() => {
        initialArrivalCount += 1;
    });
    assert.equal(initialArrivalCount, 1);

    const snapshot = world.save();

    world.load(snapshot);
    world.update(1);
    let postLoadArrivalCount = 0;

    arrivals.forEach(() => {
        postLoadArrivalCount += 1;
    });

    const restored = world
        .query(all(Position, Rotation, PathFollowing, PathMovementTag))
        .first();

    assert.ok(restored?.read(PathFollowing).arrived);
    assert.equal(postLoadArrivalCount, 0);
    arrivals.dispose();
    world.dispose();
});

test('malformed path codec input is rejected before the existing world is reset', () => {
    const world = makeWorld();
    const entity = makeEntity(world);

    followPath(
        entity,
        preparePath([
            {
                kind: 'arc',
                center: { x: 0, y: 0 },
                radius: 2,
                startAngle: 0,
                sweepAngle: Math.PI,
            },
        ]),
        { speed: 1 },
    );
    world.update(0.5);
    const snapshot = JSON.parse(world.save());
    const savedFollowing = findSavedValue(
        snapshot,
        '@forge-ecs/path-following/path-following@1',
    );

    savedFollowing.path[0].radius = -1;

    assert.throws(() => {
        return world.load(JSON.stringify(snapshot));
    }, /radius must not be negative/);
    assert.equal(entity.isAlive, true);
    assert.equal(entity.read(PathFollowing).distance, 0.5);
    assert.ok(entity.read(Position).x > 1.7);
    world.dispose();
});

test('default path state round-trips with undefined path and unlimited distance sentinel', () => {
    const world = makeWorld();
    const entity = makeEntity(world);

    entity.add(PathFollowing);
    const snapshot = JSON.parse(world.save());
    const savedState = findSavedValue(
        snapshot,
        '@forge-ecs/path-following/path-following@1',
    );

    assert.equal(savedState.path, null);
    assert.equal(savedState.maxDistancePerUpdate, null);
    world.load(JSON.stringify(snapshot));
    const restored = world.query(all(PathFollowing))
        .first();

    assert.ok(restored);
    assert.equal(restored.read(PathFollowing).path, undefined);
    assert.equal(restored.read(PathFollowing).distance, 0);
    assert.equal(restored.read(PathFollowing).speed, 0);
    assert.equal(
        restored.read(PathFollowing).maxDistancePerUpdate,
        Number.POSITIVE_INFINITY,
    );
    assert.equal(restored.read(PathFollowing).paused, false);
    assert.equal(restored.read(PathFollowing).arrived, false);
    world.dispose();
});

function findSavedValue(snapshot, stableId) {
    for (const savedEntity of snapshot.entities) {
        const value = savedEntity.values.find((entry) => {
            return entry.type === stableId;
        });

        if (value) {
            return value.value;
        }
    }

    throw new Error(`Snapshot is missing ${stableId}.`);
}
