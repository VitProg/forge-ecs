import test from 'node:test';
import assert from 'node:assert/strict';
import {
    createWorld,
    component,
    tag,
    all,
    none,
    multiComponent,
    relation,
    resource,
    state as defineState,
    StateBase,
    FeatureBase,
    flatCodec,
} from '../dist/src/index.js';

test('generations, world identity and wrappers survive slot recycling correctly', () => {
    const A = component(() => {
        return { value: 0 };
    });
    const w = createWorld();

    w.types.component(A);
    w.initialize();

    const first = w.newEntity();

    first.set(A, { value: 42 });

    const gid = first.gid;

    first.destroy();

    const second = w.newEntity();

    assert.equal(first.id, second.id);
    assert.equal(first.isAlive, false);
    assert.equal(w.resolve(gid), undefined);
    assert.throws(() => {
        return first.ref(A);
    });

    const foreign = createWorld();

    foreign.initialize();
    assert.throws(() => {
        return foreign.destroy(second);
    });
    second.destroy();
    second.destroy();
    w.dispose();
    foreign.dispose();
});

test('Add idempotent and Set old-delete/new-add, teardown continues after hook failures', () => {
    const calls = [];
    const A = component(
        () => {
            return { id: 1 };
        },
        {
            onAdd: (v) => {
                return calls.push(`+${v.id}`);
            },
            onDelete: (v) => {
                return calls.push(`-${v.id}`);
            },
        },
    );
    const B = component(
        () => {
            return { id: 2 };
        },
        {
            onDelete: () => {
                calls.push('B');

                throw Error('B');
            },
        },
    );
    const C = component(
        () => {
            return { id: 3 };
        },
        {
            onDelete: () => {
                return calls.push('C');
            },
        },
    );
    const w = createWorld();

    w.types.component(A)
        .component(B)
        .component(C);
    w.initialize();

    const e = w.newEntity();

    e.add(A);
    e.add(A);
    e.set(A, { id: 9 });
    e.add(B);
    e.add(C);
    assert.deepEqual(calls, ['+1', '-1', '+9']);
    assert.throws(() => {
        return e.destroy();
    }, AggregateError);
    assert.deepEqual(calls, ['+1', '-1', '+9', '-9', 'B', 'C']);
    e.destroy();
    w.dispose();
});

test('query boundaries 31/32, live recheck, nested buffers, recycled slots and new entities', () => {
    const A = component(() => {
        return { n: 0 };
    });
    const dead = tag();
    const w = createWorld();

    w.types.component(A)
        .tag(dead);
    w.initialize();

    const entities = Array.from({ length: 70 }, (_, n) => {
        return (
            w
                .newEntity()
                .set(A, { n })
        );
    });

    entities[31].setTag(dead);
    entities[32].setTag(dead);

    const seen = [];
    let nested = 0;

    w.query(all(A), none(dead))
        .forEach((e) => {
            seen.push(e.id);

            if (e.id === 0) {
                entities[1].destroy();
                w.newEntity()
                    .set(A, { n: 700 });
                entities[2].delete(A);
                w.newEntity()
                    .set(A, { n: 701 });
                w.query(all(A), none(dead))
                    .forEach(() => {
                        return nested++;
                    });
            }
        });
    assert.equal(seen.length, 66);
    assert.equal(nested, 68);
    assert(!seen.includes(1));
    assert(!seen.includes(2));
    assert(!seen.includes(31));
    assert(!seen.includes(32));
    assert(!seen.includes(70));
    assert.throws(() => {
        return (
            w
                .query(all(A))
                .forEach(() => {
                    throw Error('callback');
                })
        );
    });

    let count = 0;

    w.query(all(A))
        .forEach(() => {
            return count++;
        });
    assert.equal(count, 70);
    w.dispose();
});

test('Multi copies nested values through hook and cleans once, links clear/delete source', () => {
    let removed = 0;
    const hit = multiComponent(
        () => {
            return { data: [0] };
        },
        {
            clone: (v) => {
                return { data: [...v.data] };
            },
            onDelete: () => {
                return removed++;
            },
        },
    );
    const parts = relation({ many: true });
    const owner = relation({ onTargetDelete: 'destroy-source' });
    const w = createWorld();

    w.types.multi(hit)
        .relation(parts)
        .relation(owner);
    w.initialize();

    const a = w.newEntity();
    const b = w.newEntity();
    const c = w.newEntity();
    const payload = { data: [1] };

    a.multi(hit)
        .add(payload);
    b.multi(hit)
        .add(payload);
    payload.data[0] = 9;
    assert.equal(
        a
            .multi(hit)
            .get(0).data[0],
        1,
    );
    a
        .multi(hit)
        .get(0).data[0] = 2;
    assert.equal(
        b
            .multi(hit)
            .get(0).data[0],
        1,
    );
    a.link(parts, b)
        .link(parts, c);
    c.link(owner, b);
    assert.deepEqual(w.sources(parts, b), [a]);
    b.destroy();
    assert.equal(c.isAlive, false);
    assert.deepEqual(a.targets(parts), []);

    const stale = a.multi(hit);

    a.delete(hit);
    assert.throws(() => {
        return stale.get(0);
    });
    w.dispose();
    assert.equal(removed, 2);
});

test('snapshots fix GID references and preserve state identity, hooks balance across cycles', () => {
    let handles = 0;
    const body = component(
        () => {
            return { value: 0 };
        },
        {
            stableId: 'body',
            onAdd: () => {
                return handles++;
            },
            onDelete: () => {
                return handles--;
            },
        },
    );
    const hits = multiComponent(
        () => {
            return { r: 0 };
        },
        { stableId: 'hits' },
    );
    const parts = relation({ many: true, stableId: 'parts' });
    const active = tag({ stableId: 'active' });
    const target = component(
        () => {
            return { target: null };
        },
        {
            stableId: 'target',
            codec: {
                write: (v, ctx) => {
                    return v.target === null ? null : ctx.encodeGid(v.target);
                },
                read: (v, ctx) => {
                    return { target: v === null ? null : ctx.decodeGid(v) };
                },
            },
        },
    );

    class Health extends StateBase {
        constructor() {
            super({ health: 100 }, 1);
        }

        set(v) {
            this.setField('health', v, 1);
        }
    }

    const healthDef = defineState(
        () => {
            return new Health();
        },
        { stableId: 'health' },
    );
    const counter = resource({ stableId: 'counter' });
    const w = createWorld();

    w.types.component(body)
        .component(target)
        .multi(hits)
        .relation(parts)
        .tag(active);
    w.state.register(healthDef);
    w.setResource(counter, { value: 10 });
    w.initialize();

    const a = w.newEntity()
        .set(body, { value: 1 })
        .setTag(active);
    const b = w.newEntity()
        .set(body, { value: 2 });

    a.link(parts, b);
    a.multi(hits)
        .add({ r: 0.5 });
    a.set(target, { target: b.gid });

    const state = w.state.get(healthDef);

    state.set(80);

    const json = w.save();

    for (let i = 0; i < 10; i++) {
        const old = i === 0 ? a : w.resolve(currentA);

        w.load(json);
        assert.equal(old.isAlive, false);
        assert.equal(handles, 2);
        assert.equal(w.entityCount, 2);

        let restored;

        w.query(all(active))
            .forEach((e) => {
                return (restored = e);
            });
        assert.equal(restored.multi(hits).length, 1);
        assert.equal(
            restored.multi(hits)
                .get(0).r,
            0.5,
        );
        assert.equal(
            w
                .resolve(restored.ref(target).target)
                .ref(body).value,
            2,
        );
        assert.equal(
            w
                .resolve(restored.targets(parts)[0])
                .ref(body).value,
            2,
        );
        assert.equal(w.state.get(healthDef), state);
        assert.equal(w.getResource(healthDef.resource), state);
        assert.equal(state.read().health, 80);
        assert.equal(w.getResource(counter).value, 10);

        var currentA = restored.gid;
    }

    w.dispose();
    assert.equal(handles, 0);
});

test('bad snapshot is rejected before deleting entities and requires safe point', () => {
    const A = component(
        () => {
            return { x: 0 };
        },
        { stableId: 'a' },
    );
    const w = createWorld();

    w.types.component(A);
    w.initialize();

    const e = w.newEntity()
        .set(A, { x: 1 });
    const json = w.save();
    const invalid = JSON.parse(json);

    invalid.entities[0].values[0].value.x = 'bad';
    assert.throws(() => {
        return w.load(JSON.stringify(invalid));
    });
    assert.equal(e.ref(A).x, 1);
    assert.throws(() => {
        return w.load('{');
    });
    assert.equal(e.isAlive, true);
    assert.throws(() => {
        return (
            w
                .query(all(A))
                .forEach(() => {
                    return w.load(json);
                })
        );
    });

    let n = 0;

    w.query(all(A))
        .forEach(() => {
            return n++;
        });
    assert.equal(n, 1);
    w.dispose();
});

test('load OnRestored failure clears restored native handles', () => {
    let handles = 0;
    const A = component(
        () => {
            return { n: 0 };
        },
        {
            stableId: 'a',
            onAdd: () => {
                return handles++;
            },
            onDelete: () => {
                return handles--;
            },
        },
    );
    const w = createWorld();

    w.types.component(A);
    w.initialize();
    w.newEntity()
        .add(A);

    const json = w.save();

    assert.throws(() => {
        return w.load(json, () => {
            throw Error('restore');
        });
    });
    assert.equal(handles, 0);
    assert.equal(w.entityCount, 0);
    w.dispose();
});

test('boot failure disposes feature-owned resources and never double frees', () => {
    let freed = 0;
    const R = resource({
        onDelete: () => {
            return freed++;
        },
    });

    class F extends FeatureBase {
        registerServices(w) {
            w.setResource(R, { id: 1 });
        }

        registerSystems(w) {
            w.systems.addUpdate({
                init: () => {
                    throw Error('boot');
                },
                update: () => {
                    // Дополнительных действий не требуется.
                },
            });
        }
    }

    const w = createWorld();

    w.addFeature(new F());
    assert.throws(() => {
        return w.initialize();
    });
    assert.equal(freed, 1);
    w.dispose();
    assert.equal(freed, 1);
});

test('explicit flat codec restores into fresh world, rejects wrong fields before cleanup', () => {
    const A = component(
        () => {
            return { x: 0 };
        },
        { stableId: 'position', codec: flatCodec({ x: 0 }) },
    );
    const hit = multiComponent(
        () => {
            return { radius: 0 };
        },
        { stableId: 'hit', codec: flatCodec({ radius: 0 }) },
    );
    const source = createWorld();

    source.types.component(A)
        .multi(hit);
    source.initialize();
    source.newEntity()
        .set(A, { x: 123 })
        .multi(hit)
        .add({ radius: 2 });

    const json = source.save();
    const destination = createWorld();

    destination.types.component(A)
        .multi(hit);
    destination.initialize();
    destination.load(json);

    let restored;

    destination.query(all(A))
        .forEach((e) => {
            return (restored = e);
        });
    assert.equal(restored.ref(A).x, 123);
    assert.equal(
        restored.multi(hit)
            .get(0).radius,
        2,
    );

    const wrong = JSON.parse(json);

    wrong.entities[0].values[0].value.x = false;
    assert.throws(() => {
        return destination.load(JSON.stringify(wrong));
    });
    assert.equal(restored.isAlive, true);
    source.dispose();
    destination.dispose();
});

test('Multi active length, pool reuse, ordered and unordered removal', () => {
    const hit = multiComponent(() => {
        return { radius: 0 };
    });
    const w = createWorld();

    w.types.multi(hit);
    w.initialize();

    const hits = w.newEntity()
        .multi(hit);
    const first = hits.add({ radius: 1 });

    hits.add({ radius: 2 });
    hits.add({ radius: 3 });
    hits.remove(1);
    assert.equal(hits.get(1).radius, 3);
    assert.equal(hits.length, 2);
    hits.clear();
    assert.equal(hits.length, 0);
    assert.throws(() => {
        return hits.get(0);
    });
    assert.equal(hits.add({ radius: 10 }), first);
    hits.add({ radius: 20 });
    hits.add({ radius: 30 });
    hits.remove(0, false);
    assert.equal(hits.get(0).radius, 30);
    assert.equal(hits.get(1).radius, 20);
    w.dispose();
});

test('inverse relation index follows single replacement, unlink and restore', () => {
    const owner = relation({ stableId: 'owner' });
    const w = createWorld();

    w.types.relation(owner);
    w.initialize();

    const a = w.newEntity();
    const b = w.newEntity();
    const c = w.newEntity();

    a.link(owner, b);
    a.link(owner, c);
    assert.deepEqual(w.sources(owner, b), []);
    assert.deepEqual(w.sources(owner, c), [a]);
    a.unlink(owner, c);
    assert.deepEqual(w.sources(owner, c), []);
    a.link(owner, b);

    const raw = w.save();

    w.load(raw);

    let restoredA;

    w.query(all(owner))
        .forEach((e) => {
            return (restoredA = e);
        });
    assert.deepEqual(w.sources(owner, restoredA.targets(owner)[0]), [restoredA]);
    restoredA.destroy();
    assert.equal(w.entityCount, 2);
    w.dispose();
});

test('resource stable IDs validated before replacement, failing teardown is never repeated', () => {
    let calls = 0;
    const A = resource({
        stableId: 'service',
        onDelete: () => {
            calls++;

            throw Error('cleanup');
        },
    });
    const B = resource({ stableId: 'service' });
    const w = createWorld();

    w.setResource(A, { value: 1 });
    w.initialize();
    assert.throws(() => {
        return w.setResource(B, { value: 2 });
    });
    assert.equal(calls, 0);

    const json = w.save();

    assert.throws(() => {
        return w.load(json);
    });
    assert.equal(calls, 1);
    w.dispose();
    assert.equal(calls, 1);
});
