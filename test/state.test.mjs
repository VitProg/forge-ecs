import test from 'node:test';
import assert from 'node:assert/strict';
import { CoreState, state as defineState, StateBase } from '../dist/src/state.js';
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

class PlayerState extends StateBase {
    disposed = 0;

    constructor() {
        super({ health: 100, active: true }, 3);
    }

    setHealth(value) {
        return this.setFieldApprox('health', value, 1);
    }

    setActive(value) {
        return this.setField('active', value, 2);
    }

    invalidMutation(value) {
        return this.setField('health', value, 4);
    }

    dispose() {
        this.disposed++;
    }
}

test('state setters compare values, validate masks and expose shallow readonly view', () => {
    const state = new PlayerState();

    assert.equal(state.setHealth(100.00001), false);
    assert.equal(state.setActive(true), false);
    assert.equal(state.debugVersion, 0);
    assert.equal(state.setHealth(95), true);
    assert.equal(state.debugDirtyMask, 1);
    assert.equal(state.setActive(false), true);
    assert.equal(state.debugDirtyMask, 3);
    assert.equal(state.debugVersion, 2);
    assert.throws(() => {
        return state.invalidMutation(20);
    }, /outside All/);
    assert.equal(state.read().health, 95);
    state.clearDirty();
    state.mutable().health = 15;
    assert.equal(state.hasChanges(), false);
    state.markChanged(1);
    assert.equal(state.hasChanges(), true);
    assert.throws(() => {
        return state.markChanged(2 ** 32);
    }, /32 bits/);
    assert.throws(() => {
        return state.markChanged(1.5);
    }, /32 bits/);
});

test('state accepts class constructors and keeps factory overloads distinct', () => {
    const descriptor = defineState(PlayerState, { stableId: 'state.constructor.player' });
    const core = new CoreState(host());
    const first = core.register(descriptor);
    const second = new CoreState(host())
        .register(descriptor);

    assert.ok(first instanceof PlayerState);
    assert.ok(second instanceof PlayerState);
    assert.notEqual(first, second);

    function makePlayerState() {
        return new PlayerState();
    }

    const functionFactory = defineState(makePlayerState, {
        stableId: 'state.constructor.function-factory',
    });

    assert.ok(
        new CoreState(host())
            .register(functionFactory) instanceof PlayerState,
    );

    let factoryCalls = 0;

    assert.throws(() => {
        return defineState(() => {
            factoryCalls++;

            return new PlayerState();
        }, undefined);
    }, /State requires a non-empty stableId/);
    assert.equal(factoryCalls, 0);
});

test('state resource alias preserves identity and disposal is exactly once', () => {
    const env = host();
    const core = new CoreState(env);
    const player = defineState(
        () => {
            return new PlayerState();
        },
        { stableId: 'state.resource.player' },
    );
    const value = core.register(player);

    assert.equal(core.get(player), value);
    assert.equal(env.resources.get(player.resource.key).value, value);
    assert.equal(env.resources.get(player.resource.key).owned, false);
    assert.throws(() => {
        return core.register(player);
    }, /already registered/);
    assert.equal(
        core.tryGet(
            defineState(
                () => {
                    return new PlayerState();
                },
                { stableId: 'state.resource.missing' },
            ),
        ),
        undefined,
    );
    core.dispose();
    core.dispose();
    assert.equal(value.disposed, 1);
    assert.equal(env.resources.size, 0);
    assert.throws(() => {
        return core.get(player);
    }, /disposed/);
});

test('state dispatch coalesces changes and both receivers observe the same batch', () => {
    const env = host();
    const core = new CoreState(env);
    const player = defineState(
        () => {
            return new PlayerState();
        },
        { stableId: 'state.dispatch.player' },
    );
    const value = core.register(player);
    const first = env.events.registerEventReceiver(player.changedEvent);
    const second = env.events.registerEventReceiver(player.changedEvent);

    value.setHealth(90);
    value.setHealth(80);
    value.setActive(false);
    core.dispatch();
    assert.equal(core.hasChanges(), false);

    const a = [];
    const b = [];

    first.forEach((event) => {
        return a.push(event.value);
    });
    second.forEach((event) => {
        return b.push(event.value);
    });
    assert.equal(a.length, 1);
    assert.deepEqual(a, b);
    assert.equal(a[0].state, value);
    assert.equal(a[0].dirty, 3);
    core.dispatch();
    first.forEach(() => {
        return assert.fail('No event without a dirty change');
    });
});

test('all state batches detach before sends; changes during dispatch survive for the next barrier', () => {
    const env = host();
    const core = new CoreState(env);
    const one = defineState(
        () => {
            return new PlayerState();
        },
        { stableId: 'state.batch.one' },
    );
    const two = defineState(
        () => {
            return new PlayerState();
        },
        { stableId: 'state.batch.two' },
    );
    const first = core.register(one);
    const second = core.register(two);
    const observations = [];
    const send = env.sendEvent;

    env.sendEvent = (descriptor, value) => {
        observations.push([descriptor.key, value.dirty]);

        if (descriptor === one.changedEvent) {
            second.setActive(false);
            assert.throws(() => {
                return core.dispatch();
            }, /Recursive/);
        }

        send(descriptor, value);
    };
    first.setHealth(70);
    second.setHealth(60);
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

test('detailed batches replace general events and clear only detached data', () => {
    const detailEvent = event();

    class Storage extends StateBase {
        pending = new Map();

        addedDuringSend = false;

        constructor() {
            super({ revision: 0 }, 1);
        }

        put(key, value) {
            this.pending.set(key, value);
            this.markChanged(1);
        }

        captureDetailedChanges() {
            const current = this.pending;

            this.pending = new Map();

            return {
                send: (env) => {
                    env.sendEvent(detailEvent, [...current]);

                    if (!this.addedDuringSend) {
                        this.addedDuringSend = true;
                        this.put('during', 2);
                    }
                },
                clear: () => {
                    return current.clear();
                },
                restore: () => {
                    for (const [key, value] of current) {
                        if (!this.pending.has(key)) {
                            this.pending.set(key, value);
                        }
                    }
                },
            };
        }
    }

    const env = host();
    const core = new CoreState(env);
    const descriptor = defineState(
        () => {
            return new Storage();
        },
        { stableId: 'state.detailed.storage' },
    );
    const storage = core.register(descriptor);
    const detailed = env.events.registerEventReceiver(detailEvent);
    const general = env.events.registerEventReceiver(descriptor.changedEvent);

    storage.put('before', 1);
    core.dispatch();
    assert.equal(storage.hasChanges(), true);
    assert.deepEqual([...storage.pending], [['during', 2]]);
    core.dispatch();

    const received = [];

    detailed.forEach((event) => {
        return received.push(event.value);
    });
    assert.deepEqual(received, [[['before', 1]], [['during', 2]]]);
    general.forEach(() => {
        return assert.fail('Detailed dispatch must not duplicate the general event');
    });
    assert.equal(storage.hasChanges(), false);
});

test('failed dispatch restores uncompleted masks without dropping new changes', () => {
    const env = host();
    const core = new CoreState(env);
    const descriptor = defineState(
        () => {
            return new PlayerState();
        },
        { stableId: 'state.failed.player' },
    );
    const state = core.register(descriptor);

    state.setHealth(80);

    const send = env.sendEvent;

    env.sendEvent = () => {
        state.setActive(false);

        throw new Error('send failed');
    };
    assert.throws(() => {
        return core.dispatch();
    }, /send failed/);
    assert.equal(state.debugDirtyMask, 3);
    env.sendEvent = send;
    core.dispatch();
    assert.equal(state.hasChanges(), false);
});

test('flat state snapshot validates before apply and preserves state/resource identity', () => {
    const env = host();
    const core = new CoreState(env);
    const descriptor = defineState(
        () => {
            return new PlayerState();
        },
        { stableId: 'player' },
    );
    const state = core.register(descriptor);

    state.setHealth(80);

    const snapshot = JSON.parse(JSON.stringify(core.save(context)));

    assert.deepEqual(snapshot, [{ id: 'player', data: { health: 80, active: true } }]);
    state.setHealth(20);

    const apply = core.prepareLoad(snapshot, context);

    assert.equal(state.read().health, 20);
    apply();
    assert.equal(core.get(descriptor), state);
    assert.equal(env.resources.get(descriptor.resource.key).value, state);
    assert.equal(state.read().health, 80);
    assert.equal(state.debugDirtyMask, 3);
    assert.throws(apply, /no longer applicable/);
    assert.throws(() => {
        return core.prepareLoad(
            [{ id: 'player', data: { health: '80', active: true } }],
            context,
        );
    }, /type mismatch/);
    assert.throws(() => {
        return core.prepareLoad([], context);
    }, /schemas mismatch/);
    assert.throws(() => {
        return core.prepareLoad([...snapshot, ...snapshot], context);
    }, /duplicate/);
    assert.equal(state.read().health, 80);
});

test('complex state requires codec and explicit codec preserves collection semantics', () => {
    class Inventory extends StateBase {
        constructor() {
            super({ slots: new Map([['a', 2]]) }, 1);
        }
    }

    const core = new CoreState(host());
    const invalid = defineState(
        () => {
            return new Inventory();
        },
        { stableId: 'invalid' },
    );

    core.register(invalid);
    assert.throws(() => {
        return core.save(context);
    }, /explicit codec/);

    const other = new CoreState(host());
    const descriptor = defineState(
        () => {
            return new Inventory();
        },
        {
            stableId: 'inventory',
            codec: {
                write: (value) => {
                    return [...value.slots];
                },
                read: (raw) => {
                    if (
                        !Array.isArray(raw) ||
                        !raw.every((value) => {
                            return (
                                Array.isArray(value) &&
                                value.length === 2 &&
                                typeof value[0] === 'string' &&
                                typeof value[1] === 'number'
                            );
                        })
                    ) {
                        throw new TypeError('Invalid slots');
                    }

                    return { slots: new Map(raw) };
                },
            },
        },
    );
    const state = other.register(descriptor);
    const snapshot = other.save(context);

    state.mutable().slots.set('b', 3);
    other.prepareLoad(snapshot, context)();
    assert.deepEqual([...state.read().slots], [['a', 2]]);
    assert.equal(other.get(descriptor), state);
});

test('dispose continues after failing state cleanup and stable IDs cannot collide', () => {
    const env = host();
    const core = new CoreState(env);
    let disposed = 0;
    const bad = defineState(
        () => {
            return new PlayerState();
        },
        {
            stableId: 'one',
            onDelete: () => {
                throw new Error('bad cleanup');
            },
        },
    );

    core.register(bad);
    assert.throws(() => {
        return core.register(
            defineState(
                () => {
                    return new PlayerState();
                },
                { stableId: 'one' },
            ),
        );
    }, /Duplicate/);
    core.register(
        defineState(
            () => {
                return new PlayerState();
            },
            {
                stableId: 'two',
                onDelete: () => {
                    return disposed++;
                },
            },
        ),
    );
    assert.throws(() => {
        return core.dispose();
    }, /dispose failed/);
    assert.equal(disposed, 1);
    assert.equal(env.resources.size, 0);
    core.dispose();
});

test('load discards old detailed changes, preserves instance and invokes a full-refresh hook', () => {
    class Detailed extends StateBase {
        pending = [];

        restored = 0;

        constructor() {
            super({ count: 0 }, 1);
        }

        captureDetailedChanges() {
            const captured = this.pending;

            this.pending = [];

            return {
                send: () => {
                    // No additional action is required.
                },
                clear: () => {
                    captured.length = 0;
                },
                restore: () => {
                    this.pending.unshift(...captured);
                },
            };
        }

        onRestored() {
            this.restored++;
            this.pending.push('full-refresh');
        }
    }

    const core = new CoreState(host());
    const descriptor = defineState(
        () => {
            return new Detailed();
        },
        { stableId: 'detailed' },
    );
    const state = core.register(descriptor);
    const snapshot = core.save(context);

    state.pending.push('stale-world-change');
    state.markChanged(1);
    core.prepareLoad(snapshot, context)();
    assert.equal(core.get(descriptor), state);
    assert.equal(state.restored, 1);
    assert.deepEqual(state.pending, ['full-refresh']);
    assert.equal(state.debugDirtyMask, 1);
});
