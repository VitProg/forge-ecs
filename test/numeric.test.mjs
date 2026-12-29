import test from 'node:test';
import assert from 'node:assert/strict';
import {
    numericComponent,
    NumericSlots,
    F32,
    F64,
    I32,
    U32,
} from '../dist/src/numeric.js';
import { all, createWorld } from '../dist/src/world.js';

test('numeric schema gives unique component descriptors and defensive immutable metadata', () => {
    const schema = { x: F32, health: I32 };
    const A = numericComponent(schema);
    const B = numericComponent(schema);

    assert.equal(A.kind, 'component');
    assert.notEqual(A.key, B.key);
    assert.deepEqual(A.create(), { x: 0, health: 0 });
    schema.x = F64;
    assert.equal(A.numeric.x, F32);
    assert(Object.isFrozen(A));
    assert(Object.isFrozen(A.numeric));

    for (const bad of [
        {},
        { x: {} },
        { x: { kind: 'bad' } },
        { x: 1 },
        { [Symbol('x')]: F32 },
    ]) {
        assert.throws(() => {
            return numericComponent(bad);
        });
    }
});

test('numeric slots store exact column types and distinguish zero from absence', () => {
    const slots = new NumericSlots({ x: F32, mass: F64, signed: I32, unsigned: U32 });

    assert.equal(slots.get(0), undefined);
    assert.equal(slots.has(0), false);
    slots.set(0, { x: 1 / 3, mass: 1 / 3, signed: -2147483648, unsigned: 4294967295 });
    assert(slots.columns.x instanceof Float32Array);
    assert(slots.columns.mass instanceof Float64Array);
    assert(slots.columns.signed instanceof Int32Array);
    assert(slots.columns.unsigned instanceof Uint32Array);

    const value = slots.get(0);

    assert.equal(value.x, Math.fround(1 / 3));
    assert.equal(value.mass, 1 / 3);
    assert.equal(value.signed, -2147483648);
    assert.equal(value.unsigned, 4294967295);
    value.x = 0;
    assert.equal(slots.has(0), true);
    assert.equal(slots.columns.x[0], 0);
    assert.equal(slots.count, 1);
    assert.deepEqual([...slots.keys()], [0]);
});

test('lazy Ref is stable, writes through and follows grown backing columns', () => {
    const slots = new NumericSlots({ x: F64, count: I32 });

    slots.set(1, { x: 1, count: 2 });

    const columns = slots.columns;
    const view = slots.get(1);
    const oldArray = columns.x;

    assert.equal(slots.get(1), view);
    slots.set(1000, { x: 3, count: 4 });
    assert.equal(slots.columns, columns);
    assert.notEqual(columns.x, oldArray);
    view.x = 5;
    assert.equal(columns.x[1], 5);
    assert.equal(slots.get(1).x, 5);
    slots.set(1, { x: 7, count: 8 });
    assert.equal(view.x, 7);
    assert.equal(slots.get(1), view);
    assert.deepEqual(Object.keys(view), ['x', 'count']);
    assert.deepEqual({ ...view }, { x: 7, count: 8 });
});

test('delete, readd and clear never revive an escaped view', () => {
    const slots = new NumericSlots({ value: I32 });

    slots.set(3, { value: 10 });

    const old = slots.get(3);
    const detached = slots.snapshot(3);

    assert.equal(slots.delete(3), true);
    assert.equal(slots.delete(3), false);
    assert.throws(() => {
        return old.value;
    }, /stale/);
    assert.throws(() => {
        old.value = 20;
    }, /stale/);
    slots.set(3, { value: 30 });
    assert.notEqual(slots.get(3), old);
    assert.throws(() => {
        return old.value;
    }, /stale/);
    assert.deepEqual(detached, { value: 10 });

    const next = slots.get(3);

    slots.clear();
    slots.set(3, { value: 40 });
    assert.throws(() => {
        return next.value;
    }, /stale/);
    assert.equal(slots.get(3).value, 40);
});

test('numeric validation is atomic and refuses truncation, nonfinite and wrong shape', () => {
    const slots = new NumericSlots({ value: I32, scalar: F32 });

    slots.set(0, { value: 1, scalar: 2 });

    for (const bad of [
        { value: 3, scalar: Infinity },
        { value: 3, scalar: 1e100 },
        { value: 1.5, scalar: 2 },
        { value: 2147483648, scalar: 2 },
        { value: -2147483649, scalar: 2 },
        { value: 3, scalar: NaN },
        { value: 3 },
        { value: 3, scalar: 2, extra: 1 },
        { value: '3', scalar: 2 },
        null,
    ]) {
        assert.throws(() => {
            return slots.set(0, bad);
        });
        assert.deepEqual(slots.snapshot(0), { value: 1, scalar: 2 });
        assert.throws(() => {
            return slots.set(7, bad);
        });
        assert.equal(slots.has(7), false);
    }

    for (const id of [-1, 0.1, NaN, 0xffffffff]) {
        assert.throws(() => {
            return slots.set(id, { value: 1, scalar: 2 });
        }, RangeError);
    }

    const unsigned = new NumericSlots({ value: U32 });

    for (const value of [-1, 1.2, 4294967296]) {
        assert.throws(() => {
            return unsigned.set(0, { value });
        }, RangeError);
    }
});

test('Ref setters enforce physical domains, while raw columns expose normal TypedArray semantics', () => {
    const slots = new NumericSlots({ value: I32 });

    slots.set(0, { value: 1 });

    const view = slots.get(0);

    assert.throws(() => {
        view.value = 1.2;
    }, RangeError);
    assert.equal(view.value, 1);
    slots.columns.value[0] = 1.2;
    assert.equal(view.value, 1);
    slots.columns.value[0] = 5;
    assert.equal(view.value, 5);
    assert.throws(() => {
        slots.columns.value = new Int32Array(2);
    }, TypeError);
});

test('reentrant source getters cannot overwrite validation scratch or partially mutate data', () => {
    const slots = new NumericSlots({ x: I32, y: I32 });

    slots.set(0, { x: 1, y: 2 });

    const value = {
        get x() {
            slots.set(1, { x: 3, y: 4 });

            return 5;
        },
        y: 6,
    };

    assert.throws(() => {
        return slots.set(0, value);
    }, /already in progress/);
    assert.deepEqual(slots.snapshot(0), { x: 1, y: 2 });
    assert.equal(slots.has(1), false);
});

test('unusual own field names do not change prototypes or disappear', () => {
    const schema = Object.fromEntries([
        ['__proto__', I32],
        ['constructor', F64],
    ]);
    const descriptor = numericComponent(schema);
    const slots = new NumericSlots(descriptor.numeric);

    slots.set(
        0,
        Object.fromEntries([
            ['__proto__', 2],
            ['constructor', 3],
        ]),
    );

    const value = slots.get(0);

    assert.equal(value.__proto__, 2);
    assert.equal(value.constructor, 3);
    assert.equal(Object.getPrototypeOf(value), Object.prototype);
    assert.deepEqual(Object.keys(value), ['__proto__', 'constructor']);
});

test('ensure adds zero defaults without replacing existing values or reviving old views', () => {
    const slots = new NumericSlots({ x: F32, y: F64, signed: I32, unsigned: U32 });

    assert.equal(slots.ensure(10), undefined);
    assert.equal(slots.count, 1);
    assert.deepEqual(slots.snapshot(10), { x: 0, y: 0, signed: 0, unsigned: 0 });

    const first = slots.get(10);

    first.x = 5;
    slots.ensure(10);
    assert.equal(first.x, 5);
    assert.equal(slots.count, 1);
    assert.equal(slots.get(10), first);
    slots.delete(10);
    slots.ensure(10);
    assert.throws(() => {
        return first.x;
    }, /stale/);
    assert.deepEqual(slots.snapshot(10), { x: 0, y: 0, signed: 0, unsigned: 0 });

    for (const id of [-1, 0.1, NaN, 0xffffffff]) {
        assert.throws(() => {
            return slots.ensure(id);
        }, RangeError);
    }
});

test('default numeric codec validates schema and custom codec remains explicit override', () => {
    const descriptor = numericComponent({ x: F32, count: I32 });
    const context = {
        encodeGid() {
            throw Error('unused');
        },
        decodeGid() {
            throw Error('unused');
        },
    };

    assert.deepEqual(descriptor.codec.read({ x: 1 / 3, count: 2 }, context), {
        x: Math.fround(1 / 3),
        count: 2,
    });
    assert.deepEqual(descriptor.codec.write({ x: 1 / 3, count: 2 }, context), {
        x: Math.fround(1 / 3),
        count: 2,
    });

    for (const bad of [
        { x: 0, count: 1.5 },
        { x: 1e100, count: 2 },
        { x: 1 },
        { x: 0, count: 2, extra: 1 },
    ]) {
        assert.throws(() => {
            return descriptor.codec.read(bad, context);
        });
    }

    const codec = {
        write: (value) => {
            return value.count;
        },
        read: (value) => {
            return { count: Number(value) };
        },
    };

    assert.equal(numericComponent({ count: I32 }, { codec }).codec, codec);
});

test('World numeric Ensure/Add/Ref share typed backing columns and follow growth', () => {
    const position = numericComponent({ x: F32, ticks: I32 });
    const w = createWorld();

    w.types.component(position);
    w.initialize();

    const first = w.newEntity()
        .ensure(position);

    assert.deepEqual({ ...first.ref(position) }, { x: 0, ticks: 0 });

    const view = first.ref(position);

    assert.equal(first.add(position), view);
    view.x = 1 / 3;

    const query = w.query(all(position));

    query.forEachColumns((ids, columns) => {
        for (const id of ids) {
            columns.ticks[id]++;
        }
    });
    assert.equal(view.ticks, 1);
    assert.equal(view.x, Math.fround(1 / 3));

    let tail;

    for (let i = 0; i < 300; i++) {
        tail = w.newEntity();
    }

    tail.ensure(position)
        .ref(position).ticks = 9;
    query.forEachColumns((ids, columns) => {
        for (const id of ids) {
            columns.ticks[id]++;
        }
    });
    assert.equal(view.ticks, 2);
    assert.equal(tail.ref(position).ticks, 10);
    assert.equal(first.ensure(position), first);
    assert.equal(first.ref(position), view);
    w.dispose();
    assert.throws(() => {
        return view.ticks;
    }, /stale/);
});

test('World numeric lifecycle snapshots old numbers before invalidating Ref-views', () => {
    let created = 0;
    const deleted = [];
    const counter = numericComponent(
        { value: I32 },
        {
            onAdd: (value) => {
                created++;
                value.value++;
            },
            onDelete: (value) => {
                return deleted.push(value.value);
            },
        },
    );
    const w = createWorld();

    w.types.component(counter);
    w.initialize();

    const e = w.newEntity()
        .ensure(counter);
    const old = e.ref(counter);

    assert.equal(old.value, 1);
    e.ensure(counter);
    assert.equal(created, 1);
    old.value = 7;
    e.set(counter, { value: 10 });
    assert.deepEqual(deleted, [7]);
    assert.equal(e.ref(counter).value, 11);
    assert.throws(() => {
        return old.value;
    }, /stale/);

    const replacement = e.ref(counter);

    e.delete(counter);
    assert.deepEqual(deleted, [7, 11]);
    assert.throws(() => {
        return replacement.value;
    }, /stale/);
    e.ensure(counter);
    w.dispose();
    assert.equal(created, 3);
    assert.deepEqual(deleted, [7, 11, 1]);
});

test('World numeric default codec supports cold-world load and keeps malformed input nondestructive', () => {
    const position = numericComponent(
        { x: F32, health: I32 },
        { stableId: 'numeric.position.v1' },
    );
    const source = createWorld();

    source.types.component(position);
    source.initialize();

    const original = source.newEntity()
        .set(position, { x: 1 / 3, health: 25 });
    const old = original.ref(position);
    const json = source.save();
    const destination = createWorld();

    destination.types.component(position);
    destination.initialize();
    destination.load(json);

    let restored;

    destination.query(all(position))
        .forEach((e) => {
            return (restored = e);
        });
    assert.deepEqual(
        { ...restored.ref(position) },
        { x: Math.fround(1 / 3), health: 25 },
    );

    const data = JSON.parse(json);

    data.entities[0].values[0].value.health = 1.5;
    assert.throws(() => {
        return destination.load(JSON.stringify(data));
    }, /Int32/);
    assert.equal(restored.isAlive, true);
    assert.equal(restored.ref(position).health, 25);
    source.reset();
    assert.throws(() => {
        return old.x;
    }, /stale/);
    source.load(json);
    assert.throws(() => {
        return old.x;
    }, /stale/);
    assert.equal(original.isAlive, false);
    source.dispose();
    destination.dispose();
});

test('World numeric invalid Set preserves old data and failing onAdd rolls back allocation', () => {
    let live = 0;
    let fail = false;
    const count = numericComponent(
        { value: I32 },
        {
            onAdd: (value) => {
                live++;

                if (fail) {
                    value.value = 2147483648;
                }
            },
            onDelete: () => {
                return live--;
            },
        },
    );
    const w = createWorld();

    w.types.component(count);
    w.initialize();

    const e = w.newEntity()
        .set(count, { value: 3 });
    const view = e.ref(count);

    assert.throws(() => {
        return e.set(count, { value: 1.5 });
    }, /Int32/);
    assert.equal(e.ref(count), view);
    assert.equal(view.value, 3);
    assert.equal(live, 1);
    e.delete(count);
    assert.equal(live, 0);
    fail = true;
    assert.throws(() => {
        return e.ensure(count);
    }, /Int32/);
    assert.equal(e.has(count), false);
    assert.equal(live, 0);
    fail = false;
    e.ensure(count);
    assert.equal(live, 1);
    w.dispose();
    assert.equal(live, 0);
});

test('World load rolls back numeric onAdd mutation outside physical range', () => {
    let live = 0;
    let fail = false;
    const deleted = [];
    const count = numericComponent(
        { value: I32 },
        {
            stableId: 'numeric.load.rollback',
            onAdd: (value) => {
                live++;

                if (fail) {
                    value.value = 2147483648;
                }
            },
            onDelete: (value) => {
                live--;
                deleted.push(value.value);
            },
        },
    );
    const w = createWorld();

    w.types.component(count);
    w.initialize();

    const entity = w.newEntity()
        .set(count, { value: 3 });
    const view = entity.ref(count);
    const json = w.save();

    fail = true;
    assert.throws(() => {
        return w.load(json);
    }, /Int32/);
    assert.equal(w.entityCount, 0);
    assert.equal(live, 0);
    assert.throws(() => {
        return view.value;
    }, /stale/);
    assert.deepEqual(deleted, [3, 2147483648]);
    w.dispose();
    assert.equal(live, 0);
    assert.equal(deleted.length, 2);
});

test('World validates physical numeric range from custom codec before clearing existing entities', () => {
    let invalid = false;
    const count = numericComponent(
        { value: I32 },
        {
            stableId: 'numeric.custom.codec',
            codec: {
                write: (value) => {
                    return value.value;
                },
                read: (value) => {
                    return { value: invalid ? 1.5 : Number(value) };
                },
            },
        },
    );
    const w = createWorld();

    w.types.component(count);
    w.initialize();

    const entity = w.newEntity()
        .set(count, { value: 3 });
    const view = entity.ref(count);
    const json = w.save();

    invalid = true;
    assert.throws(() => {
        return w.load(json);
    }, /Int32/);
    assert.equal(entity.isAlive, true);
    assert.equal(entity.ref(count), view);
    assert.equal(view.value, 3);
    w.dispose();
});

test('release drops backing buffers without reviving views after later standalone reuse', () => {
    const slots = new NumericSlots({ x: F32, ticks: I32 });

    slots.ensure(1000);

    const old = slots.get(1000);
    const columns = slots.columns;

    old.x = 5;
    assert(slots.capacity >= 1001);
    slots.release();
    assert.equal(slots.capacity, 0);
    assert.equal(slots.count, 0);
    assert.equal(slots.columns, columns);
    assert.equal(columns.x.length, 0);
    assert.equal(columns.ticks.length, 0);
    assert.equal(slots.get(1000), undefined);
    assert.throws(() => {
        return old.x;
    }, /stale/);
    slots.ensure(0);
    assert.deepEqual(slots.snapshot(0), { x: 0, ticks: 0 });
    slots.ensure(1000);
    assert.throws(() => {
        return old.x;
    }, /stale/);
    assert.notEqual(slots.get(1000), old);
    assert.equal(slots.get(1000).x, 0);
    slots.release();
    assert.equal(slots.capacity, 0);
});
