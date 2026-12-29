import test from 'node:test';
import assert from 'node:assert/strict';
import {
    all,
    component,
    createWorld,
    I32,
    multiComponent,
    numericComponent,
    relation,
    tag,
} from '../dist/src/index.js';

test('typed NewEntity/SetMany prepare all values before replacing data; AddMany and DeleteMany preserve contracts', () => {
    const P = component(() => {
        return { x: 0 };
    });
    const N = numericComponent({ n: I32 });
    const dead = tag();
    const w = createWorld();

    w.types.component(P)
        .component(N)
        .tag(dead);
    w.initialize();

    const e = w.newEntity([P, { x: 1 }], [N, { n: 2 }]);

    assert(e.hasAll(P, N));
    assert(e.hasAny(dead, P));
    assert(e.hasAll());
    assert(!e.hasAny());
    assert.throws(() => {
        return e.setMany([P, { x: 9 }], [N, { n: 1.5 }]);
    }, /Int32/);
    assert.equal(e.read(P).x, 1);
    assert.equal(e.read(N).n, 2);
    e.addMany(P, N);
    assert.equal(e.read(P).x, 1);
    e.setMany([P, { x: 7 }], [N, { n: 8 }]);
    assert.equal(e.read(P).x, 7);
    assert.equal(e.deleteMany(P, P, dead), 1);
    assert(!e.has(P));
    assert(e.has(N));

    const count = w.entityCount;

    assert.throws(() => {
        return w.newEntity([P, { x: 1 }], [N, { n: NaN }]);
    }, /finite/);
    assert.equal(w.entityCount, count);
    w.dispose();
});
test('NewEntities rolls back the complete owned batch after initializer failure; cleanup continues on errors', () => {
    let active = 0;
    let deletes = 0;
    const P = component(
        () => {
            return {};
        },
        {
            onAdd: () => {
                return active++;
            },
            onDelete: () => {
                active--;
                deletes++;
            },
        },
    );
    const w = createWorld();

    w.types.component(P);
    w.initialize();
    assert.throws(() => {
        return w.newEntities(5, (e, i) => {
            e.ensure(P);

            if (i === 2) {
                throw Error('initializer');
            }
        });
    }, /initializer/);
    assert.equal(w.entityCount, 0);
    assert.equal(active, 0);
    assert.equal(deletes, 3);
    assert.deepEqual(w.newEntities(0), []);
    assert.throws(() => {
        return w.newEntities(-1);
    }, /count/i);

    const bad = component(
        () => {
            return {};
        },
        {
            onDelete: () => {
                throw Error('cleanup');
            },
        },
    );

    w.types.component(bad);
    assert.throws(() => {
        return w.newEntities(2, (e, i) => {
            e.ensure(bad);

            if (i === 1) {
                throw Error('init');
            }
        });
    }, AggregateError);
    assert.equal(w.entityCount, 0);
    w.dispose();
});
test('Clone copies components, numeric, tags, empty Multi and outgoing relations; incoming edges and resources are not cloned', () => {
    const P = component(
        () => {
            return { items: [] };
        },
        {
            clone: (value) => {
                return { items: [...value.items] };
            },
        },
    );
    const N = numericComponent({ n: I32 });
    const active = tag();
    const hit = multiComponent(() => {
        return { amount: 0 };
    });
    const empty = multiComponent(() => {
        return {};
    });
    const R = relation({ many: true });
    const w = createWorld();

    w.types.component(P)
        .component(N)
        .tag(active)
        .multi(hit)
        .multi(empty)
        .relation(R);
    w.initialize();

    const target = w.newEntity();
    const source = w
        .newEntity()
        .set(P, { items: [1] })
        .set(N, { n: 3 })
        .setTag(active)
        .link(R, target);

    source.link(R, source);
    source.multi(hit)
        .add({ amount: 7 });
    source.multi(empty);

    const incoming = w.newEntity()
        .link(R, source);
    const clone = source.clone();

    assert(clone.hasAll(P, N, active, hit, empty));
    assert.equal(clone.multi(empty).length, 0);
    clone.ref(P).items.push(2);
    clone.ref(N).n = 8;
    clone.multi(hit)
        .get(0).amount = 9;
    assert.deepEqual(source.read(P).items, [1]);
    assert.equal(source.read(N).n, 3);
    assert.equal(
        source.multi(hit)
            .get(0).amount,
        7,
    );
    assert.deepEqual(clone.targets(R), [target.gid, source.gid]);
    assert(
        w
            .sources(R, target)
            .includes(clone),
    );
    assert.deepEqual(w.sources(R, clone), []);
    assert(
        incoming.targets(R)
            .some((g) => {
                return g.id === source.id;
            }),
    );
    w.dispose();
});
test('Clone and CopyTo invoke clone hook once per component/Multi entry and normal lifecycle on copies', () => {
    let copies = 0;
    let adds = 0;
    let deletes = 0;
    const options = {
        clone: (value) => {
            copies++;

            return { value: value.value };
        },
        onAdd: () => {
            return adds++;
        },
        onDelete: () => {
            return deletes++;
        },
    };
    const P = component(() => {
        return { value: 1 };
    }, options);
    const M = multiComponent(() => {
        return { value: 1 };
    }, options);
    const w = createWorld();

    w.types.component(P)
        .multi(M);
    w.initialize();

    const source = w.newEntity()
        .ensure(P);

    source.multi(M)
        .add({ value: 2 });
    source.multi(M)
        .add({ value: 3 });
    copies = 0;

    const clone = source.clone();

    assert.equal(copies, 3);
    assert.equal(adds, 6);
    assert.equal(clone.copyTo(clone), clone);
    assert.equal(copies, 3);
    w.dispose();
    assert.equal(adds, deletes);
});
test('selected CopyTo keeps unrelated destination data and skips missing source types; copy failure preflight preserves destination', () => {
    let fail = false;
    const P = component(
        () => {
            return { x: 0 };
        },
        {
            clone: (value) => {
                if (fail) {
                    throw Error('clone');
                }

                return { ...value };
            },
        },
    );
    const V = component(() => {
        return { speed: 0 };
    });
    const missing = tag();
    const extra = tag();
    const w = createWorld();

    w.types.component(P)
        .component(V)
        .tag(missing)
        .tag(extra);
    w.initialize();

    const source = w.newEntity([P, { x: 3 }]);
    const dest = w
        .newEntity([P, { x: 9 }], [V, { speed: 5 }])
        .setTag(extra)
        .setTag(missing);

    source.copyTo(dest, P, missing);
    assert.equal(dest.read(P).x, 3);
    assert(dest.hasAll(V, extra, missing));
    dest.set(P, { x: 11 });
    fail = true;
    assert.throws(() => {
        return source.copyTo(dest);
    }, /clone/);
    assert.equal(dest.read(P).x, 11);

    const count = w.entityCount;

    assert.throws(() => {
        return source.clone();
    }, /clone/);
    assert.equal(w.entityCount, count);
    fail = false;
    dest.copyFrom(source, P);
    assert.equal(dest.read(P).x, 3);
    w.dispose();
});
test('failed Clone onAdd rolls back all new owned resources, while existing source survives', () => {
    let active = 0;
    let fail = false;
    const P = component(
        () => {
            return { acquired: false };
        },
        {
            clone: () => {
                return { acquired: false };
            },
            onAdd: (value) => {
                value.acquired = true;
                active++;

                if (fail) {
                    throw Error('onAdd');
                }
            },
            onDelete: (value) => {
                if (value.acquired) {
                    active--;
                    value.acquired = false;
                }
            },
        },
    );
    const w = createWorld();

    w.types.component(P);
    w.initialize();

    const source = w.newEntity()
        .ensure(P);

    fail = true;
    assert.throws(() => {
        return source.clone();
    }, /onAdd/);
    assert.equal(active, 1);
    assert.equal(w.entityCount, 1);
    assert(source.isAlive);
    fail = false;
    w.dispose();
    assert.equal(active, 0);
});
test('CloneEntities rolls back earlier clones if a later source fails, deduplicates inputs and rejects foreign references before creation', () => {
    const P = component(
        () => {
            return { fail: false };
        },
        {
            clone: (value) => {
                if (value.fail) {
                    throw Error('copy');
                }

                return { ...value };
            },
        },
    );
    const w = createWorld();

    w.types.component(P);
    w.initialize();

    const a = w.newEntity()
        .ensure(P);
    const b = w.newEntity()
        .ensure(P);

    b.ref(P).fail = true;
    assert.throws(() => {
        return w.cloneEntities([a, b]);
    }, /copy/);
    assert.equal(w.entityCount, 2);
    assert.equal(w.cloneEntities([a, a.gid]).length, 1);

    const other = createWorld();

    other.initialize();

    const count = w.entityCount;

    assert.throws(() => {
        return w.cloneEntities([a, other.newEntity()]);
    }, /foreign/i);
    assert.equal(w.entityCount, count);
    other.dispose();
    w.dispose();
});
test('batch destruction snapshots inputs, includes cascaded selected entities, skips stale inputs and continues cleanup', () => {
    const R = relation({ onTargetDelete: 'destroy-source' });
    const bad = component(
        () => {
            return {};
        },
        {
            onDelete: () => {
                throw Error('cleanup');
            },
        },
    );
    const w = createWorld();

    w.types.relation(R)
        .component(bad);
    w.initialize();

    const a = w.newEntity();
    const b = w.newEntity()
        .link(R, a);
    const gid = a.gid;

    assert.equal(w.destroyEntities([a, a.gid, b]), 2);
    assert.equal(w.destroyEntities([gid]), 0);
    w.newEntity()
        .ensure(bad);
    w.newEntity()
        .ensure(bad);
    assert.throws(() => {
        return w.destroyAllEntities();
    }, AggregateError);
    assert.equal(w.entityCount, 0);
    w.dispose();
});
test('query batch Add/Set/Delete/SetTag/Clone/Destroy uses one starting snapshot and invalidates caches', () => {
    const P = component(() => {
        return { x: 0 };
    });
    const N = numericComponent({ n: I32 });
    const done = tag();
    const w = createWorld();

    w.types.component(P)
        .component(N)
        .tag(done);
    w.initialize();
    w.newEntities(4, (e, i) => {
        return e.set(P, { x: i });
    });

    const q = w.query(all(P))
        .where((e) => {
            return e.read(P).x < 3;
        });

    assert.equal(q.add(N), 3);
    assert.equal(q.set(N, { n: 10 }), 3);
    assert.equal(q.setTag(done), 3);
    assert.equal(q.set(P, { x: 20 }), 3);
    assert.equal(q.count(), 0);

    const clones = w.query(all(done))
        .clone(P, done);

    assert.equal(clones.length, 3);
    assert.equal(w.entityCount, 7);
    assert.equal(
        w
            .query(all(done))
            .delete(done),
        6,
    );
    assert.equal(
        w
            .query(all(done))
            .count(),
        0,
    );
    assert.equal(
        w
            .query(all(P))
            .destroy(),
        7,
    );
    assert.equal(w.entityCount, 0);
    w.dispose();
});
test('DeleteMany attempts remaining component cleanup and batch descriptors validate before mutations', () => {
    let removed = 0;
    const bad = component(
        () => {
            return {};
        },
        {
            onDelete: () => {
                throw Error('cleanup');
            },
        },
    );
    const good = component(
        () => {
            return {};
        },
        {
            onDelete: () => {
                return removed++;
            },
        },
    );
    const w = createWorld();

    w.types.component(bad)
        .component(good);
    w.initialize();

    const e = w.newEntity()
        .addMany(bad, good);

    assert.throws(() => {
        return e.deleteMany(bad, good);
    }, AggregateError);
    assert.equal(removed, 1);
    assert(!e.hasAny(bad, good));
    assert.throws(() => {
        return (
            w
                .query()
                .add(
                    good,
                    component(() => {
                        return {};
                    }),
                )
        );
    }, /registered/i);
    assert(!e.has(good));
    w.dispose();
});
test('query Delete continues component cleanup on later entities after a throwing hook', () => {
    let deletes = 0;
    const P = component(
        () => {
            return {};
        },
        {
            onDelete: () => {
                deletes++;

                throw Error('cleanup');
            },
        },
    );
    const w = createWorld();

    w.types.component(P);
    w.initialize();
    w.newEntities(3, (e) => {
        return e.ensure(P);
    });
    assert.throws(() => {
        return (
            w
                .query(all(P))
                .delete(P)
        );
    }, AggregateError);
    assert.equal(deletes, 3);
    assert.equal(
        w
            .query(all(P))
            .count(),
        0,
    );
    w.dispose();
    assert.equal(deletes, 3);
});
test('CopyTo lifecycle failure is not a transaction but releases failed new ownership and keeps unrelated target data', () => {
    let fail = false;
    let active = 0;
    const P = component(
        () => {
            return { active: false };
        },
        {
            clone: () => {
                return { active: false };
            },
            onAdd: (value) => {
                value.active = true;
                active++;

                if (fail) {
                    throw Error('onAdd');
                }
            },
            onDelete: (value) => {
                if (value.active) {
                    active--;
                    value.active = false;
                }
            },
        },
    );
    const extra = tag();
    const w = createWorld();

    w.types.component(P)
        .tag(extra);
    w.initialize();

    const source = w.newEntity()
        .ensure(P);
    const dest = w.newEntity()
        .ensure(P)
        .setTag(extra);

    fail = true;
    assert.throws(() => {
        return source.copyTo(dest.gid);
    }, /onAdd/);
    assert(!dest.has(P));
    assert(dest.has(extra));
    assert.equal(active, 1);
    fail = false;
    w.dispose();
    assert.equal(active, 0);
});
test('all structural batch/copy entrypoints reject inside a stable query, including empty operations', () => {
    const P = component(() => {
        return { x: 0 };
    });
    const w = createWorld();

    w.types.component(P);
    w.initialize();

    const e = w.newEntity()
        .ensure(P);
    const operations = [
        () => {
            return e.setMany();
        },
        () => {
            return e.addMany();
        },
        () => {
            return e.deleteMany();
        },
        () => {
            return e.clone();
        },
        () => {
            return e.copyTo(e);
        },
        () => {
            return w.newEntities(0);
        },
        () => {
            return w.cloneEntities([]);
        },
        () => {
            return w.destroyEntities([]);
        },
        () => {
            return w.destroyAllEntities();
        },
        () => {
            return (
                w
                    .query()
                    .add()
            );
        },
        () => {
            return (
                w
                    .query()
                    .set(P, { x: 2 })
            );
        },
        () => {
            return (
                w
                    .query()
                    .delete()
            );
        },
        () => {
            return (
                w
                    .query()
                    .setTag()
            );
        },
        () => {
            return (
                w
                    .query()
                    .destroy()
            );
        },
        () => {
            return (
                w
                    .query()
                    .clone()
            );
        },
    ];

    w.query(all(P))
        .forEachStable(() => {
            for (const op of operations) {
                assert.throws(op, /stable|structural/i);
            }
        });
    assert.equal(w.entityCount, 1);
    e.setMany([P, { x: 2 }]);
    w.dispose();
});
