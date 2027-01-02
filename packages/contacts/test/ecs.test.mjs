import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld } from '@forge-ecs/core';
import {
    ContactsRuntimeResource,
    ContactsTransition,
    createContactsFeature,
} from '@forge-ecs/contacts/ecs';

const geometry = {
    normal: { x: 1, y: 0 },
    point: { x: 2, y: 0 },
    penetration: 0,
};

function createHarness(initialCollection, options = {}) {
    let collection = initialCollection;
    const world = createWorld();
    const events = [];

    world.addFeature(
        createContactsFeature({
            collect: () => {
                return typeof collection === 'function' ? collection() : collection;
            },
            ...options,
        }),
    );
    world.systems.addEventReceiver(ContactsTransition, (payload) => {
        events.push(payload);
    });
    world.initialize();

    return {
        world,
        events,
        setCollection(value) {
            collection = value;
        },
    };
}

function contact(a, b, toi, contactGeometry = geometry) {
    return {
        a: a.gid,
        b: b.gid,
        geometry: contactGeometry,
        ...(toi === undefined ? {} : { toi }),
    };
}

function complete(contacts = [], exclusions = []) {
    return { complete: true, contacts, exclusions };
}

function step(world) {
    world.fixed(1 / 60);
    world.update(0);
}

test('complete fixed frames publish immutable exact-GID events and provided TOI only', () => {
    const harness = createHarness(complete());
    const a = harness.world.newEntity();
    const b = harness.world.newEntity();

    harness.setCollection(
        complete([
            contact(a, b, 0.125),
            contact(a, b, 0.375, {
                ...geometry,
                point: { x: 7, y: 0 },
            }),
        ]),
    );
    step(harness.world);
    assert.equal(harness.events.length, 1);
    const enter = harness.events[0];

    assert.equal(enter.type, 'enter');
    assert.equal(enter.toi, 0.375);
    assert.equal(enter.geometry.point.x, 7);
    assert.equal(enter.geometry.normal.x, 1);
    assert.equal(enter.a.world, a.gid.world);
    assert.equal(enter.a.epoch, a.gid.epoch);
    assert.equal(enter.a.id, a.gid.id);
    assert.equal(enter.a.generation, a.gid.generation);
    assert.ok(Object.isFrozen(enter));
    assert.ok(Object.isFrozen(enter.a));
    assert.ok(Object.isFrozen(enter.geometry.normal));

    harness.setCollection(complete([contact(a, b)]));
    step(harness.world);
    assert.equal(harness.events.length, 2);
    assert.equal(harness.events[1].type, 'stay');
    assert.equal(harness.events[1].toi, undefined);

    harness.setCollection(complete());
    step(harness.world);
    assert.equal(harness.events.length, 3);
    assert.equal(harness.events[2].type, 'exit');
    assert.equal(harness.events[2].toi, undefined);
    harness.world.dispose();
});

test('incomplete provider passes and abort-policy exceptions emit no transitions', () => {
    const harness = createHarness(complete(), {
        onError: () => {
            return 'abort';
        },
    });
    const a = harness.world.newEntity();
    const b = harness.world.newEntity();

    harness.setCollection(complete([contact(a, b)]));
    step(harness.world);

    harness.setCollection({ complete: false, diagnostic: 'candidate budget' });
    step(harness.world);
    assert.equal(harness.events.length, 1);
    assert.equal(
        harness.world.getResource(ContactsRuntimeResource).diagnostics.incompleteFrames,
        1,
    );

    harness.setCollection(() => {
        throw new Error('recoverable provider error');
    });
    step(harness.world);
    assert.equal(harness.events.length, 1);
    assert.equal(
        harness.world.getResource(ContactsRuntimeResource).diagnostics.abortedFrames,
        1,
    );
    harness.setCollection(complete([contact(a, b)]));
    step(harness.world);
    assert.equal(harness.events.length, 2);
    assert.equal(harness.events[1].type, 'stay');
    harness.world.dispose();
});

test('deleted endpoints can emit explicit destroyed exits without dereference', () => {
    const harness = createHarness(complete());
    const a = harness.world.newEntity();
    const b = harness.world.newEntity();
    const deletedGid = a.gid;

    harness.setCollection(complete([contact(a, b)]));
    step(harness.world);
    a.destroy();
    harness.setCollection(
        complete([], [{ a: deletedGid, b: b.gid, reason: 'destroyed' }]),
    );
    step(harness.world);

    assert.equal(harness.events.length, 2);
    assert.equal(harness.events[1].type, 'exit');
    assert.equal(harness.events[1].reason, 'destroyed');
    assert.equal(harness.events[1].a.id, deletedGid.id);
    harness.world.dispose();
});

test('reset and load epochs clear old pairs without synthetic exits', () => {
    const harness = createHarness(complete());
    const a = harness.world.newEntity();
    const b = harness.world.newEntity();

    harness.setCollection(complete([contact(a, b)]));
    step(harness.world);
    assert.equal(harness.events.length, 1);

    const snapshot = harness.world.save();

    harness.world.load(snapshot);
    harness.setCollection(complete());
    step(harness.world);
    assert.equal(harness.events.length, 1);
    assert.equal(
        harness.world.getResource(ContactsRuntimeResource).tracker.activePairCount,
        0,
    );

    const loaded = harness.world.scanEntities({ limit: 4 });

    assert.equal(loaded.complete, true);
    const replacementA = loaded.entities[0];
    const replacementB = loaded.entities[1];

    assert.equal(replacementA.gid.epoch, a.gid.epoch + 1);
    harness.setCollection(complete([contact(replacementA, replacementB)]));
    step(harness.world);
    assert.equal(harness.events.length, 2);
    assert.equal(harness.events[1].type, 'enter');
    assert.equal(harness.events[1].a.epoch, replacementA.gid.epoch);

    harness.world.reset();
    harness.setCollection(complete());
    step(harness.world);
    assert.equal(harness.events.length, 2);
    assert.equal(
        harness.world.getResource(ContactsRuntimeResource).tracker.activePairCount,
        0,
    );
    harness.world.dispose();
});

test('staging failures abort atomically and default exceptions are rethrown', () => {
    const harness = createHarness(complete());
    const a = harness.world.newEntity();
    const b = harness.world.newEntity();

    harness.setCollection(complete([contact(a, b)]));
    step(harness.world);

    harness.setCollection(
        complete([
            contact(a, b),
            { ...contact(a, b), geometry: { ...geometry, penetration: -1 } },
        ]),
    );
    assert.throws(() => {
        return harness.world.fixed(1 / 60);
    }, /penetration/);
    assert.equal(harness.events.length, 1);
    assert.equal(
        harness.world.getResource(ContactsRuntimeResource).tracker.activePairCount,
        1,
    );

    const throwing = createHarness(complete());

    throwing.setCollection(() => {
        throw new Error('provider failed');
    });
    assert.throws(() => {
        return throwing.world.fixed(1 / 60);
    }, /provider failed/);
    assert.equal(throwing.events.length, 0);
    throwing.world.dispose();
    harness.world.dispose();
});
