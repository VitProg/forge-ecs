import assert from 'node:assert/strict';
import test from 'node:test';
import { all, createWorld } from '@forge-ecs/core';
import { ContactsTransition } from '@forge-ecs/contacts/ecs';
import { createRapierContactsCollector, createRapierContactsFeature } from '../dist/src/contacts.js';
import {
    AngularVelocity,
    PhysicsBody,
    PhysicsCollider,
    castRapierCircle,
    createPhysicsBodyConfig,
    createRapier2dFeature,
    getRapierBody,
    getRapierColliderOwner,
    getRapierColliders,
    overlapRapierCircle,
} from '../dist/src/index.js';
import { Position, PreviousPosition, PreviousRotation, Rotation, Velocity } from '@forge-ecs/movement';

test('body, compound collider handles, ECS removal, and world disposal', async () => {
    const world = createWorld();
    world.addFeature(await createRapier2dFeature({ gravity: { x: 0, y: 0 } }));
    world.initialize();
    const entity = world.newEntity()
        .set(Position, { x: 0, y: 0 })
        .set(PreviousPosition, { x: 0, y: 0 })
        .set(Rotation, { angle: 0 })
        .set(PreviousRotation, { angle: 0 })
        .set(Velocity, { x: 2, y: 0 })
        .set(AngularVelocity, { radiansPerSecond: 0 })
        .set(PhysicsBody, createPhysicsBodyConfig({ gravityScale: 0 }));
    const colliders = world.multi(entity, PhysicsCollider);
    const triangle = (offset) => ({
        shape: { type: 'convexHull', vertices: [{ x: -0.5, y: -0.3 }, { x: 0.6, y: 0 }, { x: -0.5, y: 0.3 }] },
        translation: { x: offset, y: 0 },
        rotation: 0,
        density: 1,
        friction: 0.5,
        restitution: 0,
        sensor: false,
        enabled: true,
    });
    colliders.add(triangle(-0.3));
    colliders.add(triangle(0.35));

    world.fixed(1 / 60);
    const body = getRapierBody(world, entity.gid);
    const handles = getRapierColliders(world, entity.gid);
    assert.ok(body);
    assert.equal(handles.length, 2);
    assert.equal(getRapierColliderOwner(world, handles[0]), entity.gid);
    assert.ok(entity.ref(Position).x > 0);

    const previousGid = entity.gid;
    const checkpoint = world.save();
    world.load(checkpoint);
    assert.equal(world.resolve(previousGid), undefined);
    const restoredEntity = world.query(all(PhysicsBody)).first();
    assert.ok(restoredEntity);
    world.fixed(1 / 60);
    assert.ok(getRapierBody(world, restoredEntity.gid));
    const restoredHandles = getRapierColliders(world, restoredEntity.gid);
    assert.equal(restoredHandles.length, 2);

    const restoredColliders = world.multi(restoredEntity, PhysicsCollider);
    restoredColliders.clear();
    restoredColliders.add({
        shape: { type: 'ball', radius: 0.25 },
        translation: { x: 0, y: 0 },
        rotation: 0,
        density: 1,
        friction: 0.5,
        restitution: 0,
        sensor: false,
        enabled: true,
    });
    world.fixed(1 / 60);
    assert.equal(getRapierColliders(world, restoredEntity.gid).length, 1);
    assert.equal(getRapierColliderOwner(world, restoredHandles[0]), undefined);

    restoredEntity.destroy();
    world.fixed(1 / 60);
    assert.equal(getRapierBody(world, restoredEntity.gid), undefined);
    world.dispose();
    assert.equal(world.isDisposed, true);
});

test('circle cast returns first accepted collider with world-space contact data', async () => {
    const world = createWorld();
    world.addFeature(await createRapier2dFeature({ gravity: { x: 0, y: 0 } }));
    world.initialize();
    const target = world.newEntity()
        .set(Position, { x: 5, y: 0 })
        .set(PreviousPosition, { x: 5, y: 0 })
        .set(Rotation, { angle: 0 })
        .set(PreviousRotation, { angle: 0 })
        .set(Velocity, { x: 0, y: 0 })
        .set(PhysicsBody, createPhysicsBodyConfig({ type: 'fixed', gravityScale: 0 }));
    world.multi(target, PhysicsCollider).add({
        shape: { type: 'cuboid', halfWidth: 1, halfHeight: 1 },
        translation: { x: 0, y: 0 },
        rotation: 0,
        density: 1,
        friction: 0.5,
        restitution: 0,
        sensor: false,
        enabled: true,
    });

    world.fixed(1 / 60);
    const hit = castRapierCircle(world, {
        origin: { x: 0, y: 0 },
        rotation: 0,
        delta: { x: 10, y: 0 },
        radius: 0.5,
        maxToi: 1,
        acceptGid: (gid) => gid.id === target.gid.id,
    });

    assert.ok(hit);
    assert.equal(hit.ownerGid.id, target.gid.id);
    assert.ok(Math.abs(hit.toi - 0.35) < 1e-4);
    assert.ok(Math.abs(hit.point.x - 4) < 1e-4);
    assert.ok(Math.abs(hit.normal.x + 1) < 1e-4);
    assert.equal(Object.isFrozen(hit), true);
    assert.equal(Object.isFrozen(hit.ownerGid), true);
    assert.equal(castRapierCircle(world, {
        origin: { x: 0, y: 0 },
        rotation: 0,
        delta: { x: 10, y: 0 },
        radius: 0.5,
        maxToi: 1,
        acceptGid: () => false,
    }), undefined);
    assert.equal(castRapierCircle(world, {
        origin: { x: 4.8, y: 0 },
        rotation: 0,
        delta: { x: 0, y: 0 },
        radius: 0.5,
        maxToi: 1,
    }), undefined);
    const overlaps = overlapRapierCircle(world, {
        center: { x: 4.8, y: 0 },
        rotation: 0,
        radius: 0.5,
        acceptGid: (gid) => gid.id === target.gid.id,
    });
    assert.equal(overlaps.length, 1);
    assert.equal(overlaps[0].ownerGid.id, target.gid.id);
    assert.equal('normal' in overlaps[0], false);
    assert.throws(() => castRapierCircle(world, {
        origin: { x: 0, y: 0 },
        rotation: 0,
        delta: { x: 10, y: 0 },
        radius: -1,
        maxToi: 1,
    }), RangeError);

    world.dispose();
});

test('compound Rapier contacts deduplicate pairs and end on separation, destruction, and reset', async () => {
    const world = createWorld();
    const events = [];
    world.addFeature(await createRapier2dFeature({ gravity: { x: 0, y: 0 }, order: 10 }));
    world.addFeature(createRapierContactsFeature({ order: 11 }));
    world.systems.addEventReceiver(ContactsTransition, (payload) => events.push(payload));
    world.initialize();
    const step = () => {
        world.fixed(1 / 60);
        world.update(0);
    };
    const emptySnapshot = world.save();

    const createCompound = (x, type) => {
        const entity = world.newEntity()
            .set(Position, { x, y: 0 })
            .set(PreviousPosition, { x, y: 0 })
            .set(Rotation, { angle: 0 })
            .set(PreviousRotation, { angle: 0 })
            .set(Velocity, { x: 0, y: 0 })
            .set(PhysicsBody, createPhysicsBodyConfig({ type, gravityScale: 0 }));
        const colliders = world.multi(entity, PhysicsCollider);
        for (let index = 0; index < 2; index++) {
            colliders.add({
                shape: { type: 'cuboid', halfWidth: 0.5, halfHeight: 0.5 },
                translation: { x: 0, y: 0 },
                rotation: 0,
                density: 1,
                friction: 0.5,
                restitution: 0,
                sensor: false,
                enabled: true,
            });
        }
        return entity;
    };

    const fixedBody = createCompound(0, 'fixed');
    const movingBody = createCompound(0.75, 'dynamic');
    step();
    assert.deepEqual(events.map((event) => event.type), ['enter']);
    assert.equal(events[0].a.id, fixedBody.gid.id);
    assert.equal(events[0].b.id, movingBody.gid.id);
    assert.ok(events[0].geometry.normal.x > 0);
    assert.ok(Number.isFinite(events[0].geometry.point.x));

    step();
    assert.deepEqual(events.map((event) => event.type), ['enter', 'stay']);

    const movingRapierBody = getRapierBody(world, movingBody.gid);
    assert.ok(movingRapierBody);
    assert.ok(movingRapierBody.mass() > 1.5);
    movingRapierBody.setTranslation({ x: 5, y: 0 }, true);
    step();
    assert.equal(events.at(-1).type, 'exit');
    assert.equal(events.at(-1).reason, 'separated');

    movingRapierBody.setTranslation({ x: 0.75, y: 0 }, true);
    step();
    assert.equal(events.at(-1).type, 'enter');
    movingBody.destroy();
    step();
    assert.equal(events.at(-1).type, 'exit');
    assert.equal(events.at(-1).reason, 'destroyed');

    createCompound(0.75, 'dynamic');
    step();
    assert.equal(events.at(-1).type, 'enter');
    const eventCountBeforeReset = events.length;

    world.load(emptySnapshot);
    step();
    assert.equal(events.length, eventCountBeforeReset);

    world.dispose();
});

test('Rapier contacts collector is an empty complete source when Rapier is absent', async () => {
    const world = createWorld();
    const collect = createRapierContactsCollector();
    const frame = collect(world);

    assert.equal(frame.complete, true);
    assert.deepEqual(frame.contacts, []);
    assert.deepEqual(frame.exclusions, []);
    world.dispose();
});
