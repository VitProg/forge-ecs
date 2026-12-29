import test from 'node:test';
import assert from 'node:assert/strict';
import {
    createWorld,
    createSystem,
    createCallOnceSystem,
    createEventSystem,
    event,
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
