import test from 'node:test';
import assert from 'node:assert/strict';
import {
    all,
    any,
    and,
    or,
    not,
    none,
    component,
    createWorld,
    numericComponent,
    I32,
    tag,
} from '../dist/src/index.js';

function fixture() {
    const P = component(() => {
        return { x: 0 };
    });
    const V = component(() => {
        return { speed: 1 };
    });
    const dead = tag();
    const w = createWorld();

    w.types.component(P)
        .component(V)
        .tag(dead);
    w.initialize();

    const entities = w.newEntities(70, (e, i) => {
        if (i % 2 === 0) {
            e.set(P, { x: i });
        }

        if (i % 3 === 0) {
            e.ensure(V);
        }

        if (i % 5 === 0) {
            e.setTag(dead);
        }
    });

    return { w, P, V, dead, entities };
}

test('Any/And/Or/Not: bitmap boundaries, empty identities, nested logical expressions and no duplicate entities', () => {
    const { w, P, V, dead, entities } = fixture();
    const filters = [
        [
            any(P, V),
            (e) => {
                return e.has(P) || e.has(V);
            },
        ],
        [
            or(all(P), all(V)),
            (e) => {
                return e.has(P) || e.has(V);
            },
        ],
        [
            and(any(P, V), not(all(dead))),
            (e) => {
                return (e.has(P) || e.has(V)) && !e.has(dead);
            },
        ],
        [
            not(or(none(P), and(all(V), none(dead)))),
            (e) => {
                return !(!e.has(P) || (e.has(V) && !e.has(dead)));
            },
        ],
        [
            all(),
            () => {
                return true;
            },
        ],
        [
            none(),
            () => {
                return true;
            },
        ],
        [
            and(),
            () => {
                return true;
            },
        ],
        [
            any(),
            () => {
                return false;
            },
        ],
        [
            or(),
            () => {
                return false;
            },
        ],
        [
            not(or()),
            () => {
                return true;
            },
        ],
    ];

    for (const [filter, expected] of filters) {
        const q = w.query(filter);
        const actual = q.toArray();

        assert.deepEqual(
            actual.map((e) => {
                return e.id;
            }),
            entities.filter(expected)
                .map((e) => {
                    return e.id;
                }),
        );
        assert.equal(new Set(actual).size, actual.length);
        assert.equal(q.count(), actual.length);
    }

    w.dispose();
});
test('extended filter caches recheck future candidates after nested mutation and recycled slots', () => {
    const { w, P, V, entities } = fixture();
    const q = w.query(or(all(P), all(V)));

    q.count();

    const seen = [];
    let replacement;

    q.forEach((e) => {
        seen.push(e);

        if (e !== entities[0]) {
            return;
        }

        entities[2].delete(P);
        entities[3].destroy();
        replacement = w.newEntity()
            .ensure(P);
        entities[1].ensure(P);
        assert(q.contains(replacement));
        q.count();
    });
    assert(!seen.includes(entities[2]));
    assert(!seen.includes(entities[3]));
    assert(!seen.includes(replacement));
    assert(!seen.includes(entities[1]));
    assert(q.contains(replacement));
    w.dispose();
});
test('typed component argument order follows mandatory All/And, never optional Or/Any branches', () => {
    const { w, P, V, dead } = fixture();
    let count = 0;

    w.query(and(all(P), or(all(dead), all(V))))
        .forEachComponents((...args) => {
            assert.equal(args.length, 1);
            assert.equal(typeof args[0].x, 'number');
            count++;
        });
    assert(count > 0);
    w.query(or(all(P), all(V)))
        .forEachComponents((...args) => {
            return assert.equal(args.length, 0);
        });
    w.query(and(all(P), and(all(V))))
        .forEachComponents((p, v) => {
            assert.equal(typeof p.x, 'number');
            assert.equal(v.speed, 1);
        });
    w.dispose();
});
test('Where reevaluates field changes on warm cache, short-circuits terminals and rejects structural writes', () => {
    const { w, P, entities } = fixture();
    let calls = 0;
    const q = w.query(all(P))
        .where((e) => {
            calls++;

            return e.read(P).x >= 4;
        });

    assert.equal(q.first(), entities[4]);
    assert.equal(calls, 3);
    assert.equal(q.one(), undefined);
    assert(q.any());
    assert(q.contains(entities[4]));

    const count = q.count();

    entities[0].ref(P).x = 100;
    assert.equal(q.count(), count + 1);
    assert.equal(q.first(), entities[0]);

    const bad = w.query(all(P))
        .where(() => {
            w.newEntity();

            return true;
        });

    assert.throws(() => {
        return bad.count();
    }, /stable|structural/i);
    assert.throws(() => {
        return (
            w
                .query(all(P))
                .where(() => {
                    return 1;
                })
                .count()
        );
    }, /boolean/i);
    entities[0].set(P, { x: 0 }); // Guard is released after an error.
    assert.equal(
        w
            .query(all(P))
            .where((e) => {
                return e.read(P).x === 4;
            })
            .one(),
        entities[4],
    );
    w.dispose();
});
test('Where composes with stable/components/columns without caching predicate membership', () => {
    const N = numericComponent({ n: I32 });
    const w = createWorld();

    w.types.component(N);
    w.initialize();

    const es = w.newEntities(5, (e, i) => {
        return e.set(N, { n: i });
    });
    const q = w.query(all(N), or(any(N), none(N)))
        .where((e) => {
            return e.read(N).n % 2 === 0;
        });

    q.forEachStableComponents((n) => {
        n.n += 10;
    });
    q.forEachColumns((ids, n) => {
        assert.equal(ids.length, 3);

        for (const id of ids) {
            n.n[id]++;
        }
    });
    assert.equal(q.count(), 0);
    assert.equal(es[0].read(N).n, 11);

    const snapshots = w.query(all(N))
        .entities();

    es[0].destroy();
    assert.equal(snapshots.length, 5);
    w.dispose();
});
test('query terminals handle empty, one, foreign/stale entities and runtime descriptor validation', () => {
    const { w, P } = fixture();
    const other = createWorld();

    other.initialize();

    const q = w.query(any());

    assert.equal(q.first(), undefined);
    assert.equal(q.one(), undefined);
    assert(!q.any());
    assert.throws(() => {
        return q.contains(other.newEntity());
    }, /foreign/i);

    const e = w.newEntity()
        .ensure(P);
    const gid = e.gid;

    e.destroy();
    assert(
        !w.query(all(P))
            .contains(gid),
    );
    assert.throws(() => {
        return w.query(
            or(
                all(
                    component(() => {
                        return {};
                    }),
                ),
            ),
        );
    }, /registered/i);
    assert.throws(() => {
        return q.add(
            component(() => {
                return {};
            }),
        );
    }, /registered/i);
    other.dispose();
    w.dispose();
});
