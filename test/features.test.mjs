import test from 'node:test';
import assert from 'node:assert/strict';
import { FeatureBase, FeatureRegistry, SystemRegistry } from '../dist/src/features.js';
import { component, event, resource } from '../dist/src/descriptors.js';
import { EventBus } from '../dist/src/events.js';
import { createWorld } from '../dist/src/world.js';
import { state, StateBase } from '../dist/src/state.js';

function host() {
    const events = new EventBus();
    const world = {
        events,
        registerEventReceiver: (def) => {
            return events.registerEventReceiver(def);
        },
        sendEvent: (def, value) => {
            return events.sendEvent(def, value);
        },
    };

    world.systems = new SystemRegistry(world);
    world.features = new FeatureRegistry(world);

    return world;
}

test('feature bootstrap runs complete passes before system Init, then respects order ties', () => {
    const w = host();
    const calls = [];

    class A extends FeatureBase {
        registerTypes() {
            calls.push('A.types');
        }

        registerState() {
            calls.push('A.state');
        }

        registerServices() {
            calls.push('A.services');
        }

        registerSystems(world) {
            calls.push('A.systems');
            world.systems.addUpdate(
                {
                    init: () => {
                        return calls.push('A.init');
                    },
                    update: () => {
                        return calls.push('A.update');
                    },
                    destroy: () => {
                        return calls.push('A.destroy');
                    },
                },
                1,
            );
        }
    }

    class B extends FeatureBase {
        registerTypes() {
            calls.push('B.types');
        }

        registerState() {
            calls.push('B.state');
        }

        registerServices() {
            calls.push('B.services');
        }

        registerSystems(world) {
            calls.push('B.systems');
            world.systems.addUpdate(
                {
                    init: () => {
                        return calls.push('B.init');
                    },
                    update: () => {
                        return calls.push('B.update');
                    },
                    destroy: () => {
                        return calls.push('B.destroy');
                    },
                },
                1,
            );
            world.systems.addUpdate(() => {
                return calls.push('first.update');
            }, -10);
        }
    }

    w.features.add(new A())
        .add(new B());
    assert.throws(() => {
        return w.features.add(new A());
    }, /уже зарегистрирована/);
    w.features.initialize();
    assert.deepEqual(calls, [
        'A.types',
        'B.types',
        'A.state',
        'B.state',
        'A.services',
        'B.services',
        'A.systems',
        'B.systems',
        'A.init',
        'B.init',
    ]);
    w.systems.update(0.1);
    assert.deepEqual(calls.slice(-3), ['first.update', 'A.update', 'B.update']);
    w.systems.dispose();
    assert.deepEqual(calls.slice(-2), ['B.destroy', 'A.destroy']);
    assert.throws(() => {
        return w.features.add(new B());
    }, /до Initialize/);
});

test('system groups remain separate and CallOnce runs Init only once', () => {
    const w = host();
    const calls = [];

    w.systems.addCallOnce({
        init: () => {
            return calls.push('once');
        },
        destroy: () => {
            return calls.push('once.destroy');
        },
    });
    w.systems.addUpdate((dt, world) => {
        assert.equal(world, w);
        calls.push(['update', dt]);
    });
    w.systems.addFixed((dt) => {
        return calls.push(['fixed', dt]);
    });
    w.systems.addLate((dt) => {
        return calls.push(['late', dt]);
    });
    w.systems.addRender((dt) => {
        return calls.push(['render', dt]);
    });
    assert.throws(() => {
        return w.systems.update(1);
    }, /ещё не инициализированы/);
    w.systems.initialize();
    w.systems.update(0.1);
    w.systems.fixed(0.02);
    w.systems.late(0.1);
    w.systems.render(0.1);
    assert.deepEqual(calls, [
        'once',
        ['update', 0.1],
        ['fixed', 0.02],
        ['late', 0.1],
        ['render', 0.1],
    ]);
    assert.throws(() => {
        return w.systems.initialize();
    }, /уже инициализировались/);
    assert.throws(() => {
        return w.systems.addUpdate(() => {
            // No additional action is required.
        });
    }, /до Initialize/);
    w.systems.dispose();
    w.systems.dispose();
    assert.equal(calls.at(-1), 'once.destroy');
});

test('rate limiter delivers entire accumulated elapsed once and resets, zero dt is paused', () => {
    const w = host();
    const elapsed = [];
    const unthrottled = [];

    w.systems.addRateLimitedUpdate(2, (dt) => {
        return elapsed.push(dt);
    });
    w.systems.addRateLimitedUpdate(0, (dt) => {
        return unthrottled.push(dt);
    });
    w.systems.initialize();
    w.systems.update(0);
    w.systems.update(0.2);
    w.systems.update(1.3);
    assert.deepEqual(elapsed, [1.5]);
    w.systems.update(0.2);
    assert.deepEqual(elapsed, [1.5]);
    w.systems.update(0.3);
    assert.deepEqual(elapsed, [1.5, 0.5]);
    assert.deepEqual(unthrottled, [0.2, 1.3, 0.2, 0.3]);
    assert.throws(() => {
        return w.systems.update(-1);
    }, /dt/);
    assert.throws(() => {
        return w.systems.update(NaN);
    }, /dt/);
    w.systems.dispose();
});

test('receiver systems have independent cursors and close receiver even if Destroy throws', () => {
    const w = host();
    const damage = event();
    const first = [];
    const second = [];

    w.systems.addEventReceiver(damage, {
        handle: (value) => {
            return first.push(value.amount);
        },
        destroy: () => {
            throw new Error('destroy receiver');
        },
    });
    w.systems.addEventReceiver(damage, (value) => {
        return second.push(value.amount);
    });
    w.systems.initialize();
    w.sendEvent(damage, { amount: 10 });
    w.systems.update(1);
    assert.deepEqual(first, [10]);
    assert.deepEqual(second, [10]);
    w.systems.update(1);
    assert.deepEqual(first, [10]);
    assert.throws(() => {
        return w.systems.dispose();
    }, AggregateError);
    w.systems.dispose();
    assert.equal(w.events.receiverCount, 0);
    w.sendEvent(damage, { amount: 20 });
    assert.deepEqual(second, [10]);
    w.events.dispose();
});

test('receiver acquired before failing Init is closed during failed bootstrap', () => {
    const w = host();
    const damage = event();
    const calls = [];

    w.systems.addEventReceiver(damage, {
        init: () => {
            calls.push('init');

            throw new Error('partial init');
        },
        handle: () => {
            // No additional action is required.
        },
        destroy: () => {
            return calls.push('destroy');
        },
    });
    assert.throws(() => {
        return w.systems.initialize();
    }, /partial init/);
    assert.deepEqual(calls, ['init', 'destroy']);
    assert.equal(w.events.receiverCount, 0);
    w.events.dispose();
});

test('failed Init cleans attempted systems in reverse, errors do not skip cleanup', () => {
    const w = host();
    const calls = [];

    w.systems.addUpdate({
        init: () => {
            return calls.push('first.init');
        },
        update: () => {
            // No additional action is required.
        },
        destroy: () => {
            calls.push('first.destroy');

            throw new Error('first.destroy');
        },
    });
    w.systems.addUpdate({
        init: () => {
            calls.push('bad.init');

            throw new Error('bad.init');
        },
        update: () => {
            // No additional action is required.
        },
        destroy: () => {
            calls.push('bad.destroy');

            throw new Error('bad.destroy');
        },
    });
    w.systems.addUpdate({
        init: () => {
            return calls.push('never.init');
        },
        update: () => {
            // No additional action is required.
        },
        destroy: () => {
            return calls.push('never.destroy');
        },
    });
    assert.throws(() => {
        return w.systems.initialize();
    }, AggregateError);
    assert.deepEqual(calls, ['first.init', 'bad.init', 'bad.destroy', 'first.destroy']);
    w.systems.dispose();
    assert.throws(() => {
        return w.systems.update(1);
    }, /закрыт/);
});

test('exception releases phase guard while reentrant same-phase updates are rejected', () => {
    const w = host();
    let runs = 0;

    w.systems.addUpdate(() => {
        runs++;
        assert.throws(() => {
            return w.systems.update(0);
        }, /Повторный запуск/);

        if (runs === 1) {
            throw new Error('callback');
        }
    });
    w.systems.initialize();
    assert.throws(() => {
        return w.systems.update(0);
    }, /callback/);
    w.systems.update(0);
    assert.equal(runs, 2);
    w.systems.dispose();
});

test('IsExecuting covers Init, stage callbacks and Destroy, including failure cleanup', () => {
    const w = host();

    assert.equal(w.systems.isExecuting, false);

    const execution = [];
    const system = {
        init: () => {
            return execution.push(['init', w.systems.isExecuting]);
        },
        update: () => {
            return execution.push(['update', w.systems.isExecuting]);
        },
        destroy: () => {
            execution.push(['destroy', w.systems.isExecuting]);

            throw new Error('cleanup');
        },
    };

    w.systems.addUpdate(system);
    w.systems.initialize();
    assert.equal(w.systems.isExecuting, false);
    w.systems.update(0);
    assert.equal(w.systems.isExecuting, false);
    assert.throws(() => {
        return w.systems.dispose();
    }, AggregateError);
    assert.equal(w.systems.isExecuting, false);
    assert.deepEqual(execution, [
        ['init', true],
        ['update', true],
        ['destroy', true],
    ]);

    const failed = host();

    failed.systems.addUpdate({
        init: () => {
            assert.equal(failed.systems.isExecuting, true);

            throw new Error('init');
        },
        update: () => {
            // No additional action is required.
        },
        destroy: () => {
            return assert.equal(failed.systems.isExecuting, true);
        },
    });
    assert.throws(() => {
        return failed.systems.initialize();
    }, /init/);
    assert.equal(failed.systems.isExecuting, false);
});

test('real World integrates feature services, receiver-driven state, barriers and one-time cleanup', () => {
    let resourceDestroyed = 0;
    let stateDestroyed = 0;

    class PlayerState extends StateBase {
        constructor() {
            super({ health: 100 }, 1);
        }

        setHealth(value) {
            this.setField('health', value, 1);
        }

        dispose() {
            stateDestroyed++;
        }
    }

    const player = state(
        () => {
            return new PlayerState();
        },
        { stableId: 'state.feature.lifecycle.player' },
    );
    const damage = event();
    const position = component(() => {
        return { x: 0 };
    });
    const service = resource({
        onDelete: () => {
            resourceDestroyed++;
        },
    });
    const w = createWorld();
    const changes = w.registerEventReceiver(player.changedEvent);
    let spawned;

    class PlayerFeature extends FeatureBase {
        registerTypes(world) {
            world.types.component(position);
        }

        registerState(world) {
            world.state.register(player);
        }

        registerServices(world) {
            world.setResource(service, { label: 'ready' });
        }

        registerSystems(world) {
            world.systems.addCallOnce((current) => {
                assert.equal(current.getResource(service).label, 'ready');
                assert.equal(
                    current.getResource(player.resource),
                    current.state.get(player),
                );
                spawned = current.newEntity()
                    .set(position, { x: 4 });
            });
            world.systems.addUpdate((_dt, current) => {
                return current.sendEvent(damage, { amount: 10 });
            }, -1);
            world.systems.addEventReceiver(damage, (value, current) => {
                const state = current.state.get(player);

                state.setHealth(state.read().health - value.amount);
            });
        }
    }

    w.addFeature(new PlayerFeature());
    w.initialize();
    assert.equal(spawned.ref(position).x, 4);
    assert.equal(
        w.state.get(player)
            .read().health,
        100,
    );
    w.update(1 / 60);

    const delivered = [];

    changes.forEach((event) => {
        return delivered.push(event.value);
    });
    assert.equal(delivered.length, 1);
    assert.equal(delivered[0].state, w.state.get(player));
    assert.equal(delivered[0].dirty, 1);
    assert.equal(
        w.state.get(player)
            .read().health,
        90,
    );
    w.late(1 / 60);
    changes.forEach(() => {
        return assert.fail('Late must not redispatch clean state');
    });
    w.dispose();
    w.dispose();
    assert.equal(resourceDestroyed, 1);
    assert.equal(stateDestroyed, 1);
    assert.equal(w.events.receiverCount, 0);
    assert.equal(spawned.isAlive, false);
});

test('real World boot failure disposes feature services and state despite system cleanup errors', () => {
    let resourceDestroyed = 0;
    let stateDestroyed = 0;

    class PlayerState extends StateBase {
        constructor() {
            super({ health: 100 }, 1);
        }

        dispose() {
            stateDestroyed++;
        }
    }

    const player = state(
        () => {
            return new PlayerState();
        },
        { stableId: 'state.feature.failure.player' },
    );
    const service = resource({
        onDelete: () => {
            resourceDestroyed++;
        },
    });
    const w = createWorld();

    class BrokenFeature extends FeatureBase {
        registerState(world) {
            world.state.register(player);
        }

        registerServices(world) {
            world.setResource(service, { fakeHandle: 1 });
        }

        registerSystems(world) {
            world.systems.addUpdate({
                init: () => {
                    throw new Error('system init');
                },
                update: () => {
                    // No additional action is required.
                },
                destroy: () => {
                    throw new Error('system destroy');
                },
            });
        }
    }

    w.addFeature(new BrokenFeature());
    assert.throws(() => {
        return w.initialize();
    }, AggregateError);
    assert.equal(resourceDestroyed, 1);
    assert.equal(stateDestroyed, 1);
    w.dispose();
    assert.equal(resourceDestroyed, 1);
    assert.equal(stateDestroyed, 1);
    assert.throws(() => {
        return w.update(1);
    }, /disposed/);
});
