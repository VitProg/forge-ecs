import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, relation } from '../dist/src/index.js';

test('bounded incoming and outgoing scans progress without repeats or retained cursors', () => {
    const world = createWorld();
    const Link = relation({ many: true });

    world.types.relation(Link);
    const hub = world.newEntity();
    const nodes = Array.from({ length: 2500 }, () => {
        return world.newEntity();
    });

    for (const node of nodes) {
        node.link(Link, hub);
    }

    for (const node of nodes.slice(0, 1000)) {
        hub.link(Link, node);
    }

    const version = world.structuralVersion;

    for (const direction of ['incoming', 'outgoing']) {
        const found = [];
        let cursor;

        do {
            const page = world.scanRelations(Link, hub, {
                direction,
                limit: 17,
                maxVisited: 11,
                ...(cursor ? { cursor } : {}),
            });

            assert.ok(page.visited <= 11);
            assert.ok(page.targets.length <= page.visited);
            assert.equal(page.structuralVersion, version);
            assert.equal(page.complete, page.nextCursor === null);
            found.push(
                ...page.targets.map((gid) => {
                    return gid.id;
                }),
            );
            const old = cursor;

            cursor = page.nextCursor;

            if (old) {
                assert.throws(() => {
                    return world.scanRelations(Link, hub, { direction, cursor: old });
                }, RangeError);
            }
        } while (cursor);

        assert.deepEqual(
            found,
            nodes.slice(0, direction === 'incoming' ? 2500 : 1000)
                .map((e) => {
                    return e.id;
                }),
        );
        assert.equal(new Set(found).size, found.length);
    }

    assert.equal(world.structuralVersion, version);
    world.dispose();
});

test('relation cursors bind world, descriptor, entity, direction and structural version', () => {
    const world = createWorld();
    const other = createWorld();
    const Link = relation({ many: true });
    const OtherLink = relation({ many: true });

    for (const w of [world, other]) {
        w.types.relation(Link)
            .relation(OtherLink);
    }

    const a = world.newEntity();
    const b = world.newEntity();
    const c = world.newEntity();
    const foreign = other.newEntity();

    a.link(Link, b)
        .link(Link, c);
    const cursor = world.scanRelations(Link, a.gid, { limit: 1 }).nextCursor;

    assert.ok(cursor);
    assert.throws(() => {
        return other.scanRelations(Link, foreign, { cursor });
    }, RangeError);
    assert.throws(() => {
        return world.scanRelations(OtherLink, a, { cursor });
    }, RangeError);
    assert.throws(() => {
        return world.scanRelations(Link, b, { cursor });
    }, RangeError);
    assert.throws(() => {
        return world.scanRelations(Link, a, { cursor, direction: 'incoming' });
    }, RangeError);
    assert.throws(() => {
        return world.scanRelations(Link, foreign);
    }, /Foreign/);
    assert.throws(() => {
        return world.scanRelations(Link, a, { cursor: {} });
    }, RangeError);
    assert.throws(() => {
        return world.scanRelations(Link, a, { limit: 0 });
    }, RangeError);
    assert.throws(() => {
        return world.scanRelations(Link, a, { maxVisited: Infinity });
    }, RangeError);
    assert.throws(() => {
        return world.scanRelations(Link, a, { direction: 'sideways' });
    }, RangeError);
    a.unlink(Link, c);
    assert.throws(() => {
        return world.scanRelations(Link, a, { cursor });
    }, RangeError);
    const resetCursor = world.scanRelations(Link, a, { limit: 1 }).nextCursor;

    a.link(Link, c);
    const beforeReset = world.scanRelations(Link, a, { limit: 1 }).nextCursor;

    world.reset();
    const fresh = world.newEntity();

    assert.notEqual(fresh.epoch, a.epoch);
    assert.throws(() => {
        return world.scanRelations(Link, a);
    }, /Stale/);
    assert.throws(() => {
        return world.scanRelations(Link, fresh, { cursor: beforeReset });
    }, RangeError);
    assert.equal(resetCursor, null);
    assert.deepEqual(world.scanRelations(Link, fresh).targets, []);
    world.dispose();
    other.dispose();
    assert.throws(() => {
        return world.scanRelations(Link, fresh);
    }, /disposed/);
});
