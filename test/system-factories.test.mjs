import test from 'node:test';
import assert from 'node:assert/strict';
import {
    createWorld,
    createSystem,
    createCallOnceSystem,
    createEventSystem,
    event,
    component,
    all,
    createFeature,
} from '../dist/src/index.js';

test('system factories preserve identity and integrate with every scheduled phase and lifecycle', () => {
    const w = createWorld();
    const calls = [];
    const system = {
        init(world) {
            assert.equal(this, system);
            assert.equal(world, w);
            calls.push('init');
        },
        update(dt, world) {
            assert.equal(this, system);
            assert.equal(world, w);
            calls.push(dt);
        },
        destroy(world) {
            assert.equal(this, system);
            assert.equal(world, w);
            calls.push('destroy');
        },
    };

    assert.equal(createSystem(system), system);

    const short = (dt, world) => {
        assert.equal(world, w);
        calls.push(dt);
    };

    assert.equal(createSystem(short), short);

    const once = {
        init: () => {
            return calls.push('once');
        },
        destroy: () => {
            return calls.push('once.destroy');
        },
    };

    assert.equal(createCallOnceSystem(once), once);

    const onceFunction = (world) => {
        assert.equal(world, w);
        calls.push('once.function');
    };

    assert.equal(createCallOnceSystem(onceFunction), onceFunction);
    w.systems.addUpdate(createSystem(system))
        .addFixed(createSystem(short))
        .addLate(createSystem(short))
        .addRender(createSystem(short))
        .addRateLimitedUpdate(2, createSystem(short))
        .addCallOnce(createCallOnceSystem(once))
        .addCallOnce(createCallOnceSystem(onceFunction));
    w.initialize();
    w.update(0.5);
    w.fixed(0.02);
    w.late(0.1);
    w.render(0.2);
    assert.deepEqual(calls, ['init', 'once', 'once.function', 0.5, 0.5, 0.02, 0.1, 0.2]);
    w.dispose();
    assert.deepEqual(calls.slice(-2), ['once.destroy', 'destroy']);
});

test('event system factory preserves handler identity and receiver lifecycle/cleanup', () => {
    const w = createWorld();
    const damage = event();
    const calls = [];
    const receiver = {
        init(world) {
            assert.equal(this, receiver);
            assert.equal(world, w);
            calls.push('init');
        },
        handle(value, world) {
            assert.equal(this, receiver);
            assert.equal(world, w);
            calls.push(value.amount);
        },
        destroy(world) {
            assert.equal(this, receiver);
            assert.equal(world, w);
            calls.push('destroy');
        },
    };
    const handler = (value, world) => {
        assert.equal(world, w);
        calls.push(value.amount * 2);
    };

    assert.equal(createEventSystem(damage, receiver), receiver);
    assert.equal(createEventSystem(damage, handler), handler);
    w.systems.addEventReceiver(damage, createEventSystem(damage, receiver))
        .addEventReceiver(damage, createEventSystem(damage, handler));
    w.initialize();
    w.sendEvent(damage, { amount: 3 });
    w.update(0.1);
    assert.deepEqual(calls, ['init', 3, 6]);
    assert.equal(w.events.receiverCount, 2);
    w.dispose();
    assert.equal(w.events.receiverCount, 0);
    assert.deepEqual(calls, ['init', 3, 6, 'destroy']);
});

test('context system descriptors isolate registration state and initialize after feature passes', () => {
    const Position = component(() => {
        return { x: 0 };
    });
    const calls = [];
    const samples = [];
    const contextual = createSystem({
        createContext(ecs) {
            calls.push(['context', ecs]);

            return {
                ecs,
                query: ecs.query(all(Position)),
                elapsed: 0,
            };
        },
        init(context, ecs) {
            assert.equal(context.ecs, ecs);
            calls.push(['init', ecs]);
        },
        update(context, dt, ecs) {
            assert.equal(context.ecs, ecs);
            context.elapsed += dt;
            samples.push([ecs, context.elapsed, context.query.count()]);
        },
        destroy(context, ecs) {
            assert.equal(context.ecs, ecs);
            calls.push(['destroy', ecs]);
        },
    });
    const feature = createFeature({
        registerTypes(ecs) {
            calls.push(['types', ecs]);
            ecs.types.component(Position);
        },
        registerServices(ecs) {
            calls.push(['services', ecs]);
        },
        registerSystems(ecs) {
            calls.push(['systems', ecs]);
            ecs.systems.addUpdate(contextual);
        },
    });
    const first = createWorld();
    const second = createWorld();

    first.addFeature(feature);
    second.addFeature(feature);
    assert.throws(() => {
        return first.addFeature(feature);
    }, /already registered/);
    first.initialize();
    second.initialize();

    assert.deepEqual(calls.slice(0, 5), [
        ['types', first],
        ['services', first],
        ['systems', first],
        ['context', first],
        ['init', first],
    ]);
    assert.deepEqual(calls.slice(5, 10), [
        ['types', second],
        ['services', second],
        ['systems', second],
        ['context', second],
        ['init', second],
    ]);
    first.update(0.25);
    first.update(0.25);
    second.update(0.75);
    assert.deepEqual(samples, [
        [first, 0.25, 0],
        [first, 0.5, 0],
        [second, 0.75, 0],
    ]);

    first.dispose();
    first.dispose();
    second.dispose();
    assert.deepEqual(calls.slice(-2), [
        ['destroy', first],
        ['destroy', second],
    ]);
});

test('context system rollback skips destroy without a context and destroys once after init failure', () => {
    const createFailure = new Error('context failed');
    const createCalls = [];
    const failedContext = createSystem({
        createContext() {
            createCalls.push('create');

            throw createFailure;
        },
        update() {
            createCalls.push('update');
        },
        destroy() {
            createCalls.push('destroy');
        },
    });
    const first = createWorld();

    first.systems.addUpdate(failedContext);
    assert.throws(
        () => {
            return first.initialize();
        },
        (error) => {
            return error === createFailure;
        },
    );
    assert.deepEqual(createCalls, ['create']);

    const initFailure = new Error('init failed');
    const lifecycle = [];
    const failedInit = createSystem({
        createContext() {
            lifecycle.push('create');

            return { ready: true };
        },
        init(context) {
            assert.equal(context.ready, true);
            lifecycle.push('init');

            throw initFailure;
        },
        update() {
            lifecycle.push('update');
        },
        destroy(context) {
            assert.equal(context.ready, true);
            lifecycle.push('destroy');
        },
    });
    const second = createWorld();

    second.systems.addUpdate(failedInit);
    assert.throws(
        () => {
            return second.initialize();
        },
        (error) => {
            return error === initFailure;
        },
    );
    second.dispose();
    assert.deepEqual(lifecycle, ['create', 'init', 'destroy']);
});
