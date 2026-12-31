import test from 'node:test';
import assert from 'node:assert/strict';
import {
    createWorld,
    component,
    numericComponent,
    F32,
    tag,
    multiComponent,
    relation,
    resource,
    event,
    state,
    createSystem,
} from '../dist/src/index.js';

test('catalog reflects world registrations and survives reset/load without global discovery', () => {
    const world = createWorld();
    const other = createWorld();
    const position = component(
        () => {
            return { x: 0 };
        },
        { name: 'Position', description: 'Coordinates' },
    );
    const numeric = numericComponent({ x: F32 }, { name: 'Numeric' });
    const marker = tag({ name: 'Marker' });
    const hits = multiComponent(
        () => {
            return { amount: 0 };
        },
        { name: 'Hits' },
    );
    const owner = relation({ name: 'Owner' });
    const service = resource({ name: 'Service', description: 'Shared service' });
    const message = event({ name: 'Message', description: 'Notification' });
    const dynamic = event({ name: 'Dynamic' });
    const game = state({
        stableId: 'game',
        name: 'Game',
        description: 'Game state',
        createData: () => {
            return { score: 0 };
        },
    });

    world.types.component(position)
        .component(numeric)
        .tag(marker)
        .multi(hits)
        .relation(owner)
        .resource(service)
        .event(message);
    world.state.register(game);
    world.registerEventReceiver(dynamic)
        .dispose();
    const catalog = world.getCatalog();

    assert.deepEqual(catalog.descriptors, [position, numeric, marker, hits, owner]);
    assert.deepEqual(catalog.resources, [service, game.resource]);
    assert.deepEqual(catalog.events, [message, dynamic, game.changedEvent]);
    assert.deepEqual(catalog.states, [game]);
    assert.equal(game.name, 'Game');
    assert.equal(game.description, 'Game state');
    assert.equal(game.changedEvent.description, 'Game state');
    assert.equal(position.description, 'Coordinates');
    assert.deepEqual(other.getCatalog().descriptors, []);
    const saved = world.save();

    world.reset();
    assert.deepEqual(world.getCatalog(), catalog);
    world.load(saved);
    assert.deepEqual(world.getCatalog(), catalog);
    const late = tag({ name: 'Late' });

    world.types.tag(late);
    assert.deepEqual(world.getCatalog().descriptors, [...catalog.descriptors, late]);
    assert.equal(catalog.descriptors.length, 5);
    world.dispose();
    assert.deepEqual(world.getCatalog().descriptors, []);
    assert.deepEqual(world.getCatalog().states, []);
    other.dispose();
});

test('registration IDs distinguish duplicate names and profiling preserves lifecycle, rate and errors', () => {
    const world = createWorld();
    const observations = [];
    const calls = [];
    const object = {
        name: 'Same',
        description: 'Object',
        init(w) {
            assert.equal(this, object);
            assert.equal(w, world);
            calls.push('init');
        },
        update(dt, w) {
            assert.equal(this, object);
            assert.equal(w, world);
            calls.push(dt);
        },
        destroy(w) {
            assert.equal(this, object);
            assert.equal(w, world);
            calls.push('destroy');
        },
    };
    const factory = createSystem({
        name: 'Same',
        createContext(w) {
            assert.equal(w, world);

            return { count: 0 };
        },
        update(ctx) {
            calls.push(++ctx.count);
        },
    });
    const failure = new Error('failure');
    const failing = () => {
        throw failure;
    };

    world.systems.addUpdate(object, 3)
        .addRateLimitedUpdate(2, factory, 4)
        .addLate(failing, 0, { name: 'Same', description: 'Fails' });
    const entries = world.getCatalog().systems;

    assert.deepEqual(
        entries.map((x) => {
            return x.id;
        }),
        [0, 1, 2],
    );
    assert.deepEqual(
        entries.map((x) => {
            return x.name;
        }),
        ['Same', 'Same', 'Same'],
    );
    const unsubscribe = world.systems.observeExecutions((entry) => {
        return observations.push(entry);
    });

    world.initialize();
    world.update(0.25);
    assert.deepEqual(
        observations.map((x) => {
            return x.system.id;
        }),
        [0],
    );
    world.update(0.25);
    assert.deepEqual(
        observations.map((x) => {
            return x.system.id;
        }),
        [0, 0, 1],
    );
    assert.throws(
        () => {
            return world.late(0);
        },
        (error) => {
            return error === failure;
        },
    );
    assert.equal(observations.at(-1).error, failure);
    assert.ok(
        observations.every((x) => {
            return x.durationMs >= 0;
        }),
    );
    unsubscribe();
    unsubscribe();
    const count = observations.length;

    world.update(0.5);
    assert.equal(observations.length, count);
    world.dispose();
    assert.equal(calls.at(-1), 'destroy');
});

test('no clock is read without a subscription, event handlers are timed individually', () => {
    const world = createWorld();
    const message = event();
    const calls = [];
    const handler = {
        handle(value, w) {
            assert.equal(this, handler);
            assert.equal(w, world);
            calls.push(value);
        },
    };

    world.systems.addEventReceiver(message, handler, 0, { name: 'Handler' });
    world.initialize();
    const original = globalThis.performance;

    try {
        globalThis.performance = {
            now() {
                throw new Error('unexpected clock');
            },
        };
        world.sendEvent(message, 1);
        world.update(1);
    } finally {
        globalThis.performance = original;
    }

    const observed = [];
    const stop = world.systems.observeExecutions((entry) => {
        return observed.push(entry);
    });

    world.update(1);
    assert.equal(observed.length, 0);
    world.sendEvent(message, 2);
    world.sendEvent(message, 3);
    world.update(1);
    assert.equal(observed.length, 2);
    assert.deepEqual(calls, [1, 2, 3]);
    stop();
    world.dispose();
});

test('multiple subscriptions, late registrations, once and disposal', () => {
    const world = createWorld();
    const first = [];
    const second = [];
    const stopFirst = world.systems.observeExecutions((x) => {
        return first.push(x);
    });

    world.systems.addCallOnce(
        () => {
            return undefined;
        },
        0,
        { name: 'Once' },
    );
    world.systems.addUpdate(() => {
        return undefined;
    }, 1);
    const stopSecond = world.systems.observeExecutions((x) => {
        return second.push(x);
    });

    world.initialize();
    assert.equal(first.length, 1);
    assert.equal(second.length, 1);
    stopFirst();
    world.update(1);
    assert.equal(first.length, 1);
    assert.equal(second.length, 2);
    world.dispose();
    stopSecond();
});
