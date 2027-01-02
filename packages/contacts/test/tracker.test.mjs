import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactTracker } from '../dist/src/index.js';

const world = Symbol('world');
const geometry = { normal: { x: 1, y: 0 }, point: { x: 2, y: 3 }, penetration: 0.25 };
const gid = (id, generation = 0, epoch = 0, owner = world) => {
    return {
        world: owner,
        epoch,
        id,
        generation,
    };
};

test('undirected pairs deduplicate, emit enter/stay/exit, and preserve canonical normal', () => {
    const tracker = new ContactTracker();

    tracker.beginFrame(1 / 60);
    tracker.submit(gid(2), gid(1), geometry);
    tracker.submit(gid(1), gid(2), { ...geometry, normal: { x: -1, y: 0 } });
    const entered = tracker.endFrame();

    assert.equal(entered.events.length, 1);
    assert.equal(entered.events[0].type, 'enter');
    assert.equal(entered.events[0].a.id, 1);
    assert.equal(entered.events[0].geometry.normal.x, -1);

    tracker.beginFrame(1 / 60);
    tracker.submit(gid(1), gid(2), geometry);
    assert.equal(tracker.endFrame().events[0].type, 'stay');
    tracker.beginFrame(1 / 60);
    assert.equal(tracker.endFrame().events[0].type, 'exit');
    assert.equal(tracker.activePairCount, 0);
});

test('identity includes world, epoch, id, and generation', () => {
    const tracker = new ContactTracker();

    tracker.beginFrame(1);
    tracker.submit(gid(1), gid(2), geometry);
    tracker.endFrame();
    tracker.beginFrame(1);
    tracker.submit(gid(1, 1), gid(2), geometry);
    tracker.submit(gid(1, 0, 1), gid(2), geometry);
    tracker.submit(
        gid(1, 0, 0, Symbol('world')),
        gid(2, 0, 0, Symbol('other')),
        geometry,
    );
    const result = tracker.endFrame();

    assert.equal(
        result.events.filter((event) => {
            return event.type === 'enter';
        }).length,
        3,
    );
    assert.equal(
        result.events.filter((event) => {
            return event.type === 'exit';
        }).length,
        1,
    );
});

test('abort and event overflow retain the last committed frame without false exits', () => {
    const tracker = new ContactTracker({ maxEventsPerFrame: 1 });

    tracker.beginFrame(1);
    tracker.submit(gid(1), gid(2), geometry);
    tracker.endFrame();
    tracker.beginFrame(1);
    tracker.abortFrame();
    assert.equal(tracker.activePairCount, 1);
    tracker.beginFrame(1);
    tracker.submit(gid(3), gid(4), geometry);
    const result = tracker.endFrame();

    assert.equal(result.committed, false);
    assert.equal(result.reason, 'event-overflow');
    assert.deepEqual(result.events, []);
    assert.equal(tracker.activePairCount, 1);
    tracker.beginFrame(1);
    tracker.submit(gid(1), gid(2), geometry);
    assert.equal(tracker.endFrame().events[0].type, 'stay');
});

test('snapshots and event payloads are immutable copies with bounded output', () => {
    const tracker = new ContactTracker();
    const submittedGeometry = {
        normal: { ...geometry.normal },
        point: { ...geometry.point },
        penetration: geometry.penetration,
    };

    tracker.beginFrame(0.5);
    tracker.submit(gid(1), gid(2), submittedGeometry);
    const event = tracker.endFrame().events[0];

    submittedGeometry.normal.x = 9;
    assert.equal(event.geometry.normal.x, 1);
    assert.equal(tracker.snapshot(0).length, 0);
    const snapshot = tracker.snapshot(1);

    assert.equal(snapshot.length, 1);
    assert.equal(snapshot[0].geometry.normal.x, 1);
    assert.ok(Object.isFrozen(snapshot[0].geometry.normal));
});

test('directed mode keeps endpoint order as part of the key', () => {
    const tracker = new ContactTracker({ mode: 'directed' });

    tracker.beginFrame(1);
    tracker.submit(gid(1), gid(2), geometry);
    tracker.submit(gid(2), gid(1), geometry);
    assert.equal(tracker.endFrame().events.length, 2);
});

test('exclusions validate identities, exit reasons, and contact geometry', () => {
    const tracker = new ContactTracker();

    tracker.beginFrame(1);
    assert.throws(() => {
        return tracker.exclude({ ...gid(1), id: -1 }, gid(2), 'removed');
    }, /ContactGid/);
    assert.throws(() => {
        return tracker.exclude(gid(1), gid(1), 'removed');
    }, /distinct endpoints/);
    assert.throws(() => {
        return tracker.exclude(gid(1), gid(2), 'unknown');
    }, /Exit reason/);
    assert.throws(() => {
        return tracker.submit(gid(1), gid(2), { ...geometry, penetration: -1 });
    }, /penetration/);
    assert.throws(() => {
        return tracker.submit(gid(1), gid(2), { ...geometry, normal: { x: 0, y: 0 } });
    }, /unit vector/);
    tracker.abortFrame();
});
