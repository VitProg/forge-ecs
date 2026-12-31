import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, event, state } from '../dist/src/index.js';

test('bounded scan visits holes, rejects stale cursors and preserves entity lifetimes', () => {
    const world = createWorld();
    const entities = Array.from({ length: 8 }, () => {
        return world.newEntity();
    });

    for (const entity of entities.slice(0, 6)) {
        entity.destroy();
    }

    const version = world.structuralVersion;
    const first = world.scanEntities({ limit: 1, maxVisited: 3 });

    assert.deepEqual(first.entities, []);
    assert.equal(first.visited, 3);
    assert.equal(first.complete, false);
    const other = createWorld();
    const others = Array.from({ length: 8 }, () => {
        return other.newEntity();
    });

    for (const entity of others.slice(0, 6)) {
        entity.destroy();
    }

    assert.throws(() => {
        return other.scanEntities({ cursor: first.nextCursor });
    }, RangeError);
    other.dispose();
    const second = world.scanEntities({
        cursor: first.nextCursor,
        limit: 1,
        maxVisited: 10,
    });

    assert.equal(second.entities[0], entities[6]);
    assert.equal(world.structuralVersion, version);
    const reused = world.newEntity();

    assert.notEqual(reused, entities[5]);
    assert.equal(entities[5].isAlive, false);
    assert.throws(() => {
        return world.scanEntities({ cursor: second.nextCursor });
    }, RangeError);
    const beforeReset = world.scanEntities({ limit: 1 });

    world.reset();
    const fresh = world.newEntity();

    assert.equal(fresh.id, 0);
    assert.notEqual(fresh.epoch, entities[0].epoch);
    assert.throws(() => {
        return world.scanEntities({ cursor: beforeReset.nextCursor });
    }, RangeError);
    assert.throws(() => {
        return world.scanEntities({ maxVisited: 0 });
    }, RangeError);
    world.dispose();
    assert.throws(() => {
        return world.scanEntities();
    }, /disposed/);
});

test('event observation handles no receiver, clone failure, nested sends and unsubscription', () => {
    const world = createWorld();
    const signal = event();
    const nested = event();
    const broken = event({
        clone() {
            throw new Error('clone failed');
        },
    });
    const records = [];
    const stop = world.events.observe((entry) => {
        records.push([entry.definition, entry.stage, entry.value]);

        if (entry.stage === 'before') {
            world.sendEvent(nested, 9);
        }

        throw new Error('observer failed');
    });

    world.sendEvent(signal, 1);
    assert.equal(world.events.receiverCount, 0);
    assert.deepEqual(
        records.map((record) => {
            return record[1];
        }),
        ['before', 'completed'],
    );
    const receiver = world.events.registerEventReceiver(broken);

    assert.throws(() => {
        return world.sendEvent(broken, 2);
    }, /clone failed/);
    assert.deepEqual(
        records.slice(-2)
            .map((record) => {
                return record[1];
            }),
        ['before', 'failed'],
    );
    stop();
    stop();
    world.sendEvent(signal, 3);
    assert.equal(records.length, 4);
    receiver.dispose();
    world.dispose();
});

test('state dispatch reports captured masks, committed batches and rollback after failure', () => {
    const world = createWorld();
    const one = state({
        stableId: 'one',
        createData: () => {
            return { value: 0 };
        },
    });
    const two = state({
        stableId: 'two',
        createData: () => {
            return { value: 0 };
        },
        captureDetailedChanges: () => {
            return {
                send() {
                    throw new Error('dispatch failed');
                },
                clear() {
                    // Тестовый пакет не хранит отдельный буфер значений.
                },
                restore() {
                    // Проверяется rollback dirty mask, а не пользовательского буфера.
                },
            };
        },
    });
    const a = world.state.register(one);
    const b = world.state.register(two);
    const seen = [];
    const stop = world.state.observeDispatch((entry) => {
        seen.push([entry.definition, entry.stage, entry.dirty, entry.version]);

        throw new Error('observer failed');
    });

    a.set('value', 1);
    b.set('value', 2);
    assert.throws(() => {
        return world.state.dispatch();
    }, /dispatch failed/);
    assert.deepEqual(
        seen.map((entry) => {
            return [entry[0].stableId, ...entry.slice(1)];
        }),
        [
            ['one', 'before-send', 1, 1],
            ['one', 'committed', 1, 1],
            ['two', 'before-send', 1, 1],
            ['two', 'rolledback', 1, 1],
        ],
    );
    assert.equal(a.hasChanges(), false);
    assert.equal(b.hasChanges(), true);
    stop();
    world.dispose();
});

test('dispatch observes detached versions while new changes survive rollback of later batches', () => {
    const world = createWorld();
    const first = state({
        stableId: 'first',
        createData: () => {
            return { value: 0 };
        },
    });
    const last = state({
        stableId: 'last',
        createData: () => {
            return { value: 0 };
        },
    });
    let b;
    const failing = state({
        stableId: 'middle',
        createData: () => {
            return { value: 0 };
        },
        captureDetailedChanges: () => {
            return {
                send() {
                    b.set('value', 2);

                    throw new Error('failed');
                },
                clear() {
                    // Тестовый пакет не хранит отдельный буфер значений.
                },
                restore() {
                    // Проверяется rollback dirty mask, а не пользовательского буфера.
                },
            };
        },
    });
    const a = world.state.register(first);

    b = world.state.register(failing);
    const c = world.state.register(last);
    const records = [];

    world.state.observeDispatch((entry) => {
        return records.push([entry.definition.stableId, entry.stage, entry.version]);
    });
    a.set('value', 1);
    b.set('value', 1);
    c.set('value', 1);
    assert.throws(() => {
        return world.state.dispatch();
    }, /failed/);
    assert.deepEqual(records, [
        ['first', 'before-send', 1],
        ['first', 'committed', 1],
        ['middle', 'before-send', 1],
        ['middle', 'rolledback', 1],
        ['last', 'rolledback', 1],
    ]);
    assert.equal(a.hasChanges(), false);
    assert.equal(b.debugVersion, 2);
    assert.equal(b.hasChanges(), true);
    assert.equal(c.hasChanges(), true);
    world.dispose();
});
