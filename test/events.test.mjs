import test from 'node:test';
import assert from 'node:assert/strict';
import { event, component } from '../dist/src/descriptors.js';
import { EventBus } from '../dist/src/events.js';

test('receivers read independently and reclaim only their common prefix', () => {
    const bus = new EventBus();
    const damage = event();
    const a = bus.registerEventReceiver(damage);
    const b = bus.registerEventReceiver(damage);

    bus.sendEvent(damage, { amount: 10 });
    bus.sendEvent(damage, { amount: 20 });

    const first = [];

    a.forEach((e) => {
        return first.push(e.value.amount);
    });
    assert.deepEqual(first, [10, 20]);
    assert.equal(bus.bufferedEventCount, 2);

    const second = [];

    b.forEach((e) => {
        return second.push(e.value.amount);
    });
    assert.deepEqual(second, first);
    assert.equal(bus.bufferedEventCount, 0);
    a.forEach(() => {
        return assert.fail('already consumed');
    });
    bus.sendEvent(damage, { amount: 30 });
    a.forEach((e) => {
        return assert.equal(e.value.amount, 30);
    });
    b.forEach((e) => {
        return assert.equal(e.value.amount, 30);
    });
    bus.dispose();
});

test('late registration sees only future records and no-subscriber sends do not retain payloads', () => {
    const bus = new EventBus();
    const signal = event();

    for (let i = 0; i < 10_000; i++) {
        bus.sendEvent(signal, i);
    }

    assert.equal(bus.bufferedEventCount, 0);

    const first = bus.registerEventReceiver(signal);

    bus.sendEvent(signal, 1);

    const late = bus.registerEventReceiver(signal);

    bus.sendEvent(signal, 2);

    const values = [];

    late.forEach((e) => {
        return values.push(e.value);
    });
    assert.deepEqual(values, [2]);
    first.dispose();
    assert.equal(bus.bufferedEventCount, 0);
    bus.deleteEventReceiver(late);
    bus.deleteEventReceiver(late);
    assert.equal(bus.receiverCount, 0);
    bus.sendEvent(signal, 3);
    assert.equal(bus.bufferedEventCount, 0);
});

test('handler sends are deferred for the reading receiver and nested reads are rejected', () => {
    const bus = new EventBus();
    const signal = event();
    const receiver = bus.registerEventReceiver(signal);

    bus.sendEvent(signal, 1);

    const values = [];

    receiver.forEach((e) => {
        values.push(e.value);
        bus.sendEvent(signal, e.value + 1);
        assert.throws(() => {
            return receiver.forEach(() => {
                // Дополнительных действий не требуется.
            });
        }, /Nested/);
    });
    assert.deepEqual(values, [1]);
    assert.equal(bus.bufferedEventCount, 1);
    receiver.forEach((e) => {
        return values.push(e.value);
    });
    assert.deepEqual(values, [1, 2]);
    assert.equal(bus.bufferedEventCount, 0);
});

test('a throwing handler consumes its current record but retains unvisited records', () => {
    const bus = new EventBus();
    const signal = event();
    const receiver = bus.registerEventReceiver(signal);

    for (let i = 1; i <= 3; i++) {
        bus.sendEvent(signal, i);
    }

    assert.throws(() => {
        return receiver.forEach(() => {
            throw new Error('handler failed');
        });
    }, /handler failed/);

    const rest = [];

    receiver.forEach((e) => {
        return rest.push(e.value);
    });
    assert.deepEqual(rest, [2, 3]);
    assert.equal(bus.bufferedEventCount, 0);
});

test('receiver disposal from a handler stops its batch without affecting another receiver', () => {
    const bus = new EventBus();
    const signal = event();
    const first = bus.registerEventReceiver(signal);
    const second = bus.registerEventReceiver(signal);

    bus.sendEvent(signal, 1);
    bus.sendEvent(signal, 2);

    const values = [];

    first.forEach((e) => {
        values.push(e.value);
        first.dispose();
    });
    assert.deepEqual(values, [1]);
    assert.throws(() => {
        return first.forEach(() => {
            // Дополнительных действий не требуется.
        });
    }, /disposed/);
    second.forEach((e) => {
        return values.push(e.value);
    });
    assert.deepEqual(values, [1, 1, 2]);
    assert.equal(bus.bufferedEventCount, 0);
});

test('Clear preserves subscriptions, cancels an active old batch and resets cursors', () => {
    const bus = new EventBus();
    const signal = event();
    const first = bus.registerEventReceiver(signal);
    const second = bus.registerEventReceiver(signal);

    bus.sendEvent(signal, 1);
    bus.sendEvent(signal, 2);
    first.forEach((e) => {
        assert.equal(e.value, 1);
        bus.clear();
        bus.sendEvent(signal, 3);
    });
    assert.equal(first.isDisposed, false);

    const values = [];

    first.forEach((e) => {
        return values.push(e.value);
    });
    second.forEach((e) => {
        return values.push(e.value);
    });
    assert.deepEqual(values, [3, 3]);
    assert.equal(bus.bufferedEventCount, 0);
});

test('world ownership and teardown prevent cross-bus or stale access', () => {
    const first = new EventBus();
    const second = new EventBus();
    const signal = event();
    const receiver = first.registerEventReceiver(signal);

    assert.throws(() => {
        return second.deleteEventReceiver(receiver);
    }, /another/);
    assert.throws(() => {
        return second.deleteEventReceiver({
            dispose() {
                // Дополнительных действий не требуется.
            },
            forEach() {
                // Дополнительных действий не требуется.
            },
            isDisposed: false,
        });
    }, /another/);
    assert.throws(() => {
        return first.registerEventReceiver(
            component(() => {
                return { x: 0 };
            }),
        );
    }, /event descriptor/);
    first.sendEvent(signal, 1);
    first.dispose();
    first.dispose();
    receiver.dispose();
    assert.equal(receiver.isDisposed, true);
    assert.equal(first.bufferedEventCount, 0);
    assert.equal(first.receiverCount, 0);
    assert.throws(() => {
        return first.sendEvent(signal, 2);
    }, /disposed/);
    assert.throws(() => {
        return first.registerEventReceiver(signal);
    }, /disposed/);
    assert.throws(() => {
        return first.clear();
    }, /disposed/);
    assert.throws(() => {
        return receiver.forEach(() => {
            // Дополнительных действий не требуется.
        });
    }, /disposed/);
});

test('clone controls event data ownership without running component lifecycle hooks', () => {
    const bus = new EventBus();
    let clones = 0;
    let lifecycle = 0;
    const signal = event({
        clone: (value) => {
            clones++;

            return { items: [...value.items] };
        },
        onAdd: () => {
            return lifecycle++;
        },
        onDelete: () => {
            return lifecycle++;
        },
    });

    bus.sendEvent(signal, { items: [0] });
    assert.equal(clones, 0);

    const a = bus.registerEventReceiver(signal);
    const b = bus.registerEventReceiver(signal);
    const source = { items: [1] };

    bus.sendEvent(signal, source);
    source.items.push(2);

    let shared;

    a.forEach((e) => {
        assert.deepEqual(e.value.items, [1]);
        shared = e.value;
    });
    b.forEach((e) => {
        assert.equal(e.value, shared);
    });
    assert.equal(clones, 1);
    bus.dispose();
    assert.equal(lifecycle, 0);
});

test('same debug names are independent tokens and falsified shared keys are rejected', () => {
    const bus = new EventBus();
    const A = event({ name: 'same' });
    const B = event({ name: 'same' });
    const a = bus.registerEventReceiver(A);
    const b = bus.registerEventReceiver(B);

    bus.sendEvent(A, 1);
    b.forEach(() => {
        return assert.fail('different channel');
    });
    a.forEach((e) => {
        return assert.equal(e.value, 1);
    });
    assert.throws(() => {
        return bus.sendEvent({ ...A }, 2);
    }, /collision/);
});

test('IsReading tracks nested callbacks independently of receiver disposal and always unwinds', () => {
    const bus = new EventBus();
    const signal = event();
    const outer = bus.registerEventReceiver(signal);
    const inner = bus.registerEventReceiver(signal);

    assert.equal(bus.isReading, false);
    bus.sendEvent(signal, 1);
    outer.forEach(() => {
        assert.equal(bus.isReading, true);
        outer.dispose();
        assert.equal(
            bus.isReading,
            true,
            'disposing the active receiver must not hide an active callback',
        );
        assert.throws(() => {
            return inner.forEach(() => {
                assert.equal(bus.isReading, true);
                inner.dispose();
                assert.equal(bus.receiverCount, 0);
                assert.equal(bus.isReading, true);

                throw new Error('inner handler failed');
            });
        }, /inner handler failed/);
        assert.equal(
            bus.isReading,
            true,
            'unwinding the inner read must retain the outer read guard',
        );
    });
    assert.equal(bus.isReading, false);

    const throwing = bus.registerEventReceiver(signal);

    bus.sendEvent(signal, 2);
    assert.throws(() => {
        return throwing.forEach(() => {
            assert.equal(bus.isReading, true);

            throw new Error('outer handler failed');
        });
    }, /outer handler failed/);
    assert.equal(bus.isReading, false);
    throwing.forEach(() => {
        return assert.fail('the throwing callback already consumed its record');
    });
    assert.equal(bus.isReading, false);
    bus.sendEvent(signal, 3);
    throwing.forEach(() => {
        bus.dispose();
        assert.equal(
            bus.isReading,
            true,
            'disposing a bus cannot end a callback still on the stack',
        );
    });
    assert.equal(bus.isReading, false);
});
