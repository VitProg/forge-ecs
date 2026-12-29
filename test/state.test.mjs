import test from 'node:test';
import assert from 'node:assert/strict';
import { CoreState, state as defineState } from '../dist/src/state.js';
import { event } from '../dist/src/descriptors.js';
import { EventBus } from '../dist/src/events.js';

const context = {
    encodeGid: (value) => {
        return value;
    },
    decodeGid: (value) => {
        return value;
    },
};

function host() {
    const events = new EventBus();
    const resources = new Map();

    return {
        events,
        resources,
        sendEvent: (descriptor, value) => {
            return events.sendEvent(descriptor, value);
        },
        setResource: (descriptor, value, owned) => {
            return resources.set(descriptor.key, { value, owned });
        },
        deleteResource: (descriptor) => {
            resources.delete(descriptor.key);
        },
    };
}

function createPlayerState(options = {}) {
    return defineState({
        stableId: 'test.player',
        sections: {
            Health: 1,
            Status: 2,
        },
        createData() {
            return {
                health: 100,
                active: true,
            };
        },
        actions(context) {
            return {
                damage(amount) {
                    return context.patch(
                        { health: Math.max(0, context.read().health - amount) },
                        ['Health'],
                    );
                },
                setActive(active) {
                    return context.set('active', active, ['Status']);
                },
            };
        },
        ...options,
    });
}

test('object state actions infer data and patch only changed values', () => {
    const descriptor = createPlayerState();
    const state = new CoreState(host())
        .register(descriptor);

    assert.equal(state.actions.damage(0), false);
    assert.equal(state.actions.setActive(true), false);
    assert.equal(state.debugVersion, 0);
    assert.equal(state.actions.damage(5), true);
    assert.equal(state.debugDirtyMask, 1);
    assert.equal(state.actions.setActive(false), true);
    assert.equal(state.debugDirtyMask, 3);
    assert.equal(state.debugVersion, 2);
    assert.equal(state.read().health, 95);
    assert.equal(state.read().active, false);
});

test('typed section names support explicit patch masks and reject invalid masks', () => {
    const descriptor = createPlayerState();
    const state = new CoreState(host())
        .register(descriptor);

    state.patch({ health: 80 });
    assert.equal(state.debugDirtyMask, 3);
    state.clearDirty();
    state.patch({ health: 70 }, ['Health']);
    assert.equal(state.debugDirtyMask, 1);
    assert.throws(() => {
        return state.markChanged('unknown');
    }, /Unknown dirty section/);
    assert.throws(() => {
        return state.patch({ active: true }, []);
    }, /At least one/);
    assert.throws(() => {
        return state.markChanged();
    }, /At least one/);
    const invalid = defineState({
        stableId: 'test.invalid-section',
        sections: { None: 0 },
        createData() {
            return { value: 1 };
        },
    });

    assert.throws(() => {
        return (
            new CoreState(host())
                .register(invalid)
        );
    }, /one-bit/);
});

test('setApprox and patch use Object.is and epsilon no-op semantics', () => {
    const descriptor = createPlayerState();
    const state = new CoreState(host())
        .register(descriptor);

    assert.equal(state.setApprox('health', 100.00001), false);
    assert.equal(state.setApprox('health', 99.8, 0.1, ['Health']), true);
    assert.equal(state.read().health, 99.8);
    state.clearDirty();
    assert.equal(state.set('active', true), false);
    assert.equal(state.patch({ active: true }), false);
    assert.equal(state.hasChanges(), false);
    assert.throws(() => {
        return state.setApprox('health', Number.NaN);
    }, /finite numbers/);
    assert.throws(() => {
        return state.setApprox('health', 2, -1);
    }, /epsilon/);
});

test('runtime context and actions are isolated per world and survive data replacement', () => {
    const runtimes = [];
    const descriptor = defineState({
        stableId: 'test.runtime-isolation',
        createData() {
            return { count: 0 };
        },
        createContext() {
            const runtime = { calls: 0 };

            runtimes.push(runtime);

            return runtime;
        },
        actions(context) {
            return {
                increment() {
                    context.runtime.calls++;
                    context.patch({ count: context.read().count + 1 });
                },
            };
        },
    });
    const first = new CoreState(host());
    const second = new CoreState(host());
    const firstHandle = first.register(descriptor);
    const secondHandle = second.register(descriptor);
    const saved = first.save(context);

    firstHandle.actions.increment();
    firstHandle.actions.increment();
    secondHandle.actions.increment();
    assert.notEqual(runtimes[0], runtimes[1]);
    assert.equal(firstHandle.read().count, 2);
    assert.equal(secondHandle.read().count, 1);

    const originalData = firstHandle.read();

    first.prepareLoad(saved, context)();
    assert.equal(first.get(descriptor), firstHandle);
    assert.notEqual(firstHandle.read(), originalData);
    assert.equal(firstHandle.read().count, 0);
    firstHandle.actions.increment();
    assert.equal(firstHandle.read().count, 1);
    assert.equal(runtimes[0].calls, 3);
    assert.equal(runtimes[1].calls, 1);
});

test('resource aliases preserve handle identity and disposal runs exactly once', () => {
    const env = host();
    const disposed = [];
    const descriptor = defineState({
        stableId: 'test.resource',
        createData() {
            return { count: 0 };
        },
        createContext() {
            const runtime = { disposeCalls: 0 };

            disposed.push(runtime);

            return runtime;
        },
        dispose(context) {
            context.runtime.disposeCalls++;
        },
    });
    const core = new CoreState(env);
    const value = core.register(descriptor);

    assert.equal(core.get(descriptor), value);
    assert.equal(env.resources.get(descriptor.resource.key).value, value);
    assert.equal(env.resources.get(descriptor.resource.key).owned, false);
    assert.throws(() => {
        return core.register(descriptor);
    }, /already registered/);
    core.dispose();
    core.dispose();
    assert.equal(disposed[0].disposeCalls, 1);
    assert.equal(env.resources.size, 0);
});

test('dispatch coalesces changes and receivers observe the same handle batch', () => {
    const env = host();
    const core = new CoreState(env);
    const descriptor = createPlayerState({ stableId: 'test.dispatch' });
    const value = core.register(descriptor);
    const first = env.events.registerEventReceiver(descriptor.changedEvent);
    const second = env.events.registerEventReceiver(descriptor.changedEvent);

    value.actions.damage(10);
    value.actions.damage(10);
    value.actions.setActive(false);
    core.dispatch();
    assert.equal(core.hasChanges(), false);

    const a = [];
    const b = [];

    first.forEach((entry) => {
        a.push(entry.value);
    });
    second.forEach((entry) => {
        b.push(entry.value);
    });
    assert.equal(a.length, 1);
    assert.deepEqual(a, b);
    assert.equal(a[0].state, value);
    assert.equal(a[0].dirty, 3);
    core.dispatch();
    first.forEach(() => {
        assert.fail('No event without a dirty change');
    });
});

test('all batches detach before send and changes during dispatch survive', () => {
    const env = host();
    const core = new CoreState(env);
    const one = createPlayerState({ stableId: 'test.batch.one' });
    const two = createPlayerState({ stableId: 'test.batch.two' });
    const first = core.register(one);
    const second = core.register(two);
    const observations = [];
    const send = env.sendEvent;

    env.sendEvent = (descriptor, value) => {
        observations.push([descriptor.key, value.dirty]);

        if (descriptor === one.changedEvent) {
            second.actions.setActive(false);
            assert.throws(() => {
                core.dispatch();
            }, /Recursive/);
        }

        send(descriptor, value);
    };
    first.actions.damage(30);
    second.actions.damage(40);
    core.dispatch();
    assert.deepEqual(
        observations.map((value) => {
            return value[1];
        }),
        [1, 1],
    );
    assert.equal(second.debugDirtyMask, 2);
    observations.length = 0;
    core.dispatch();
    assert.deepEqual(
        observations.map((value) => {
            return value[1];
        }),
        [2],
    );
    assert.equal(core.hasChanges(), false);
});

test('detailed changes detach, replace general events, and restore on failure', () => {
    const detailEvent = event();
    const env = host();
    const core = new CoreState(env);
    const descriptor = defineState({
        stableId: 'test.detailed',
        sections: { Revision: 1 },
        createData() {
            return { revision: 0 };
        },
        createContext() {
            return { pending: new Set(), addedDuringSend: false };
        },
        actions(context) {
            return {
                touch(index) {
                    context.runtime.pending.add(index);
                    context.set('revision', context.read().revision + 1, ['Revision']);
                },
            };
        },
        captureDetailedChanges(context) {
            if (context.runtime.pending.size === 0) {
                return undefined;
            }

            const captured = context.runtime.pending;

            context.runtime.pending = new Set();

            return {
                send(currentHost) {
                    for (const index of captured) {
                        currentHost.sendEvent(detailEvent, { index });
                    }

                    if (!context.runtime.addedDuringSend) {
                        context.runtime.addedDuringSend = true;
                        context.runtime.pending.add(9);
                        context.set('revision', context.read().revision + 1, [
                            'Revision',
                        ]);
                    }
                },
                clear() {
                    captured.clear();
                },
                restore() {
                    for (const index of captured) {
                        context.runtime.pending.add(index);
                    }
                },
            };
        },
    });
    const store = core.register(descriptor);
    const detailed = env.events.registerEventReceiver(detailEvent);
    const general = env.events.registerEventReceiver(descriptor.changedEvent);

    store.actions.touch(2);
    store.actions.touch(7);
    core.dispatch();
    assert.equal(store.hasChanges(), true);
    assert.equal(store.read().revision, 3);
    core.dispatch();

    const received = [];

    detailed.forEach((entry) => {
        received.push(entry.value.index);
    });
    assert.deepEqual(received, [2, 7, 9]);
    general.forEach(() => {
        assert.fail('Detailed dispatch must not duplicate the general event');
    });
    assert.equal(store.hasChanges(), false);
});

test('failed detailed event send restores the detached buffer and dirty mask', () => {
    const detailEvent = event();
    const env = host();
    const core = new CoreState(env);
    const descriptor = defineState({
        stableId: 'test.failed-detailed',
        sections: { Items: 1 },
        createData() {
            return { revision: 0 };
        },
        createContext() {
            return { pending: new Set() };
        },
        actions(context) {
            return {
                add(index) {
                    context.runtime.pending.add(index);
                    context.set('revision', context.read().revision + 1, ['Items']);
                },
            };
        },
        captureDetailedChanges(context) {
            const captured = context.runtime.pending;

            context.runtime.pending = new Set();

            return {
                send(currentHost) {
                    for (const index of captured) {
                        currentHost.sendEvent(detailEvent, { index });
                    }
                },
                clear() {
                    captured.clear();
                },
                restore() {
                    for (const index of captured) {
                        context.runtime.pending.add(index);
                    }
                },
            };
        },
    });
    const value = core.register(descriptor);
    const send = env.sendEvent;

    value.actions.add(3);
    env.sendEvent = () => {
        throw new Error('detailed send failed');
    };
    assert.throws(() => {
        core.dispatch();
    }, /detailed send failed/);
    assert.equal(value.debugDirtyMask, 1);
    env.sendEvent = send;
    core.dispatch();
    assert.equal(value.hasChanges(), false);
});

test('snapshot validation preserves handle and runtime while replacing data', () => {
    const runtimes = [];
    let restored = 0;
    const descriptor = defineState({
        stableId: 'test.snapshot',
        createData() {
            return { health: 100, active: true };
        },
        createContext() {
            const runtime = { calls: 0 };

            runtimes.push(runtime);

            return runtime;
        },
        actions(context) {
            return {
                damage(amount) {
                    context.runtime.calls++;
                    context.patch({ health: context.read().health - amount });
                },
            };
        },
        onRestored(context) {
            restored++;
            context.runtime.calls += 1;
        },
    });
    const env = host();
    const core = new CoreState(env);
    const value = core.register(descriptor);
    const snapshot = core.save(context);

    value.actions.damage(20);
    const beforeLoad = value.read();
    const apply = core.prepareLoad(snapshot, context);

    assert.equal(value.read().health, 80);
    apply();
    assert.equal(core.get(descriptor), value);
    assert.equal(env.resources.get(descriptor.resource.key).value, value);
    assert.notEqual(value.read(), beforeLoad);
    assert.equal(value.read().health, 100);
    assert.equal(value.debugDirtyMask, 1);
    assert.equal(restored, 1);
    assert.equal(runtimes[0].calls, 2);
    assert.throws(apply, /no longer applicable/);
    assert.throws(() => {
        return core.prepareLoad(
            [{ id: 'test.snapshot', data: { health: '100', active: true } }],
            context,
        );
    }, /type mismatch/);
    assert.throws(() => {
        return core.prepareLoad([], context);
    }, /schemas mismatch/);
});

test('complex state requires codec and codec validation preserves collections', () => {
    const invalid = defineState({
        stableId: 'test.invalid-map',
        createData() {
            return { slots: new Map([['a', 2]]) };
        },
    });
    const invalidCore = new CoreState(host());

    invalidCore.register(invalid);
    assert.throws(() => {
        return invalidCore.save(context);
    }, /explicit codec/);

    const descriptor = defineState({
        stableId: 'test.inventory',
        createData() {
            return { slots: new Map([['a', 2]]) };
        },
        codec: {
            write(data) {
                return [...data.slots];
            },
            read(raw) {
                if (
                    !Array.isArray(raw) ||
                    !raw.every((entry) => {
                        return (
                            Array.isArray(entry) &&
                            entry.length === 2 &&
                            typeof entry[0] === 'string' &&
                            typeof entry[1] === 'number'
                        );
                    })
                ) {
                    throw new TypeError('Invalid slots');
                }

                return { slots: new Map(raw) };
            },
        },
    });
    const core = new CoreState(host());
    const value = core.register(descriptor);
    const snapshot = core.save(context);

    value.mutable().slots.set('b', 3);
    core.prepareLoad(snapshot, context)();
    assert.deepEqual([...value.read().slots], [['a', 2]]);
    assert.equal(core.get(descriptor), value);
});

test('dispose callbacks run once even when one state cleanup fails', () => {
    const env = host();
    const core = new CoreState(env);
    let disposed = 0;
    const bad = defineState({
        stableId: 'test.dispose.bad',
        createData() {
            return { value: 1 };
        },
        dispose() {
            throw new Error('bad cleanup');
        },
    });
    const good = defineState({
        stableId: 'test.dispose.good',
        createData() {
            return { value: 2 };
        },
        dispose() {
            disposed++;
        },
    });

    core.register(bad);
    core.register(good);
    assert.throws(() => {
        core.dispose();
    }, /dispose failed/);
    core.dispose();
    assert.equal(disposed, 1);
    assert.equal(env.resources.size, 0);
});

test('actions factory failure disposes its runtime exactly once', () => {
    const runtime = { released: false };
    const actionError = new Error('actions factory failed');
    let disposeCount = 0;
    const descriptor = defineState({
        stableId: 'test.actions-factory-failure',
        createData() {
            return { value: 0 };
        },
        createContext() {
            return runtime;
        },
        actions() {
            throw actionError;
        },
        dispose(context) {
            assert.equal(context.runtime, runtime);
            disposeCount++;
            runtime.released = true;
        },
    });
    const core = new CoreState(host());

    assert.throws(
        () => {
            core.register(descriptor);
        },
        (error) => {
            return error === actionError;
        },
    );
    assert.equal(disposeCount, 1);
    assert.equal(runtime.released, true);
});

test('actions factory and runtime cleanup failures are both preserved', () => {
    const actionError = new Error('actions factory failed');
    const disposeError = new Error('runtime cleanup failed');
    const descriptor = defineState({
        stableId: 'test.actions-and-dispose-failure',
        createData() {
            return { value: 0 };
        },
        createContext() {
            return { released: false };
        },
        actions() {
            throw actionError;
        },
        dispose(context) {
            context.runtime.released = true;

            throw disposeError;
        },
    });
    const core = new CoreState(host());

    assert.throws(
        () => {
            core.register(descriptor);
        },
        (error) => {
            assert.ok(error instanceof AggregateError);
            assert.deepEqual(error.errors, [actionError, disposeError]);

            return true;
        },
    );
});

test('mutable access requires a manual mark and the high 32-bit section is supported', () => {
    const descriptor = defineState({
        stableId: 'test.mutable-high-bit',
        sections: {
            Highest: 0x80000000,
        },
        createData() {
            return { value: 1 };
        },
    });
    const value = new CoreState(host())
        .register(descriptor);

    value.mutable().value = 2;
    assert.equal(value.hasChanges(), false);
    value.markChanged('Highest');
    assert.equal(value.debugDirtyMask, 0x80000000);

    const invalid = defineState({
        stableId: 'test.invalid-wide-section',
        sections: {
            Invalid: 0x100000000,
        },
        createData() {
            return { value: 1 };
        },
    });

    assert.throws(() => {
        return (
            new CoreState(host())
                .register(invalid)
        );
    }, /32 bits/);
});
