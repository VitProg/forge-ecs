import test from 'node:test';
import assert from 'node:assert/strict';
import {
    all,
    any,
    and,
    or,
    not,
    component,
    createWorld,
    relation,
    relatedTo,
    relatedFrom,
    reachableTo,
    reachableFrom,
    withTarget,
    withSource,
    tag,
} from '../dist/src/index.js';

function fixture() {
    const R = relation({ many: true, stableId: 'edges' });
    const active = tag();
    const P = component(() => {
        return { x: 0 };
    });
    const w = createWorld();

    w.types.relation(R)
        .tag(active)
        .component(P);
    w.initialize();

    const es = w.newEntities(5, (e, i) => {
        return e.set(P, { x: i });
    });
    const [a, b, c, d, e] = es;

    a.link(R, b)
        .link(R, c);
    b.link(R, d);
    c.link(R, d);
    d.link(R, a);
    e.setTag(active);

    return { w, R, active, P, es, a, b, c, d, e };
}

const ids = (values) => {
    return (
        values
            .map((e) => {
                return e.id;
            })
            .sort((a, b) => {
                return a - b;
            })
    );
};

test('graph BFS is cycle-safe, deterministic by edge order, unique and depth bounded in both directions', () => {
    const { w, R, a, b, c, d, e } = fixture();

    assert.deepEqual(w.traverse(R, a), [b, c, d]);
    assert.deepEqual(w.descendants(R, a), [b, c, d]);
    assert.deepEqual(w.ancestors(R, d), [b, c, a]);
    assert.deepEqual(w.traverse(R, a, { includeStart: true }), [a, b, c, d]);
    assert.deepEqual(w.traverse(R, a, { maxDepth: 1 }), [b, c]);
    assert.deepEqual(w.traverse(R, a, { maxDepth: 0 }), []);
    assert.deepEqual(w.traverse(R, e), []);
    w.dispose();
});
test('FindPath returns shortest endpoint-inclusive path and handles nonzero cycles versus zero-edge identity', () => {
    const { w, R, a, b, c, d, e } = fixture();

    assert.deepEqual(w.findPath(R, a, d), [a, b, d]);
    assert.deepEqual(w.findPath(R, a, d, { maxDepth: 1 }), []);
    assert.deepEqual(w.findPath(R, d, b, { direction: 'incoming' }), [d, b]);
    assert.deepEqual(w.findPath(R, a, a), [a, b, d, a]);
    assert(w.hasPath(R, a, a));
    assert.deepEqual(w.findPath(R, e, e), []);
    assert.deepEqual(w.findPath(R, e, e, { includeStart: true, maxDepth: 0 }), [e]);
    assert(!w.hasPath(R, a, e));
    a.link(R, d);
    assert.deepEqual(w.findPath(R, a, d), [a, d]);
    w.dispose();
});
test('direct and transitive graph filters select exact sources/targets with cycle and self-edge semantics', () => {
    const { w, R, a, b, c, d, e } = fixture();

    assert.deepEqual(
        ids(
            w
                .query(relatedTo(R, d))
                .toArray(),
        ),
        ids([b, c]),
    );
    assert.deepEqual(
        ids(
            w
                .query(relatedFrom(R, a))
                .toArray(),
        ),
        ids([b, c]),
    );
    assert.deepEqual(
        ids(
            w
                .query(reachableTo(R, d))
                .toArray(),
        ),
        ids([a, b, c, d]),
    );
    assert.deepEqual(
        ids(
            w
                .query(reachableFrom(R, a, { maxDepth: 1 }))
                .toArray(),
        ),
        ids([b, c]),
    );
    assert.deepEqual(
        w
            .query(reachableFrom(R, e, { maxDepth: 0 }))
            .toArray(),
        [],
    );
    assert.deepEqual(
        w
            .query(reachableFrom(R, e, { includeStart: true, maxDepth: 0 }))
            .toArray(),
        [e],
    );
    e.link(R, e);
    assert.deepEqual(
        w
            .query(relatedTo(R, e))
            .toArray(),
        [e],
    );
    assert(
        w
            .query(reachableTo(R, e))
            .contains(e),
    );
    w.dispose();
});
test('neighbor predicates compose with logical and graph filters without passing optional target components to callbacks', () => {
    const { w, R, active, P, a, b, c, d, e } = fixture();

    d.setTag(active);
    assert.deepEqual(
        ids(
            w
                .query(withTarget(R, all(active)))
                .toArray(),
        ),
        ids([b, c]),
    );
    assert.deepEqual(
        ids(
            w
                .query(withSource(R, all(active)))
                .toArray(),
        ),
        ids([a]),
    );

    const q = w.query(
        all(P),
        and(withTarget(R, or(all(active), relatedTo(R, a))), not(relatedTo(R, b))),
    );
    const values = [];

    q.forEachComponents((...args) => {
        assert.equal(args.length, 1);
        values.push(args[0].x);
    });
    assert.deepEqual(values, [1, 2]);
    assert.deepEqual(
        ids(
            w
                .query(withTarget(R, any()))
                .toArray(),
        ),
        [],
    );
    assert.deepEqual(
        ids(
            w
                .query(withTarget(R))
                .toArray(),
        ),
        ids([a, b, c, d]),
    );
    w.dispose();
});
test('graph cache invalidates when existing single or many edge targets change without relation presence changes', () => {
    const R = relation({ many: true });
    const singleRelation = relation();
    const w = createWorld();

    w.types.relation(R)
        .relation(singleRelation);
    w.initialize();

    const [a, b, c, d] = w.newEntities(4);

    a.link(R, b)
        .link(singleRelation, b);
    b.link(R, d);

    const direct = w.query(relatedTo(R, c));
    const transitive = w.query(reachableTo(R, d));
    const single = w.query(relatedTo(singleRelation, b));

    assert.equal(direct.count(), 0);
    assert.equal(transitive.count(), 2);
    assert.equal(single.count(), 1);
    a.link(R, c);
    assert(direct.contains(a));
    a.unlink(R, b);
    assert(!transitive.contains(a));
    a.link(singleRelation, c);
    assert.equal(single.count(), 0);
    assert(
        w
            .query(relatedTo(singleRelation, c))
            .contains(a),
    );
    a.delete(R);
    assert.equal(direct.count(), 0);
    w.dispose();
});
test('graph snapshot excludes newly matching entities during nested rebuild and rechecks removed future candidates', () => {
    const R = relation({ many: true });
    const w = createWorld();

    w.types.relation(R);
    w.initialize();

    const [root, a, b, c] = w.newEntities(4);

    a.link(R, root);
    b.link(R, root);

    const q = w.query(relatedTo(R, root));
    const seen = [];

    q.forEach((entity) => {
        seen.push(entity);

        if (entity === a) {
            b.unlink(R, root);
            c.link(R, root);
            assert.equal(q.count(), 2);
        }
    });
    assert.deepEqual(seen, [a]);
    assert.deepEqual(q.toArray(), [a, c]);
    w.dispose();
});
test('graph endpoints remain stale after destruction/recycling/load while endpoint-free neighbor queries refresh', () => {
    const { w, R, a, b } = fixture();
    const q = w.query(relatedTo(R, b));
    const neighbors = w.query(withTarget(R));

    assert(q.contains(a));

    const json = w.save();

    w.load(json);
    assert.equal(q.count(), 0);
    assert(neighbors.count() > 0);

    const fresh = w.getEntities()[0];

    assert(fresh);

    const target = w.newEntity();
    const bound = w.query(relatedTo(R, target));

    fresh.link(R, target);
    assert.equal(bound.count(), 1);

    const oldId = target.id;

    target.destroy();

    const replacement = w.newEntity();

    assert.equal(replacement.id, oldId);
    fresh.link(R, replacement);
    assert.equal(bound.count(), 0);
    w.dispose();
});
test('graph deletion policies, reverse indexes and cloned outgoing edges remain coherent', () => {
    const { w, R, a, b, c, d } = fixture();
    const clone = a.clone(R);

    assert.deepEqual(w.traverse(R, clone, { maxDepth: 1 }), [b, c]);

    const q = w.query(relatedTo(R, d));

    assert.equal(q.count(), 2);
    d.destroy();
    assert.equal(q.count(), 0);
    assert.deepEqual(b.targets(R), []);
    assert.deepEqual(c.targets(R), []);
    assert.deepEqual(w.sources(R, b), [a, clone]);
    w.dispose();
});
test('graph API validates foreign/stale refs, relation descriptors and options before traversal', () => {
    const { w, R, P, a } = fixture();
    const other = createWorld();

    other.initialize();

    const foreign = other.newEntity();

    assert.throws(() => {
        return w.query(relatedTo(R, foreign));
    }, /foreign/i);
    assert.throws(() => {
        return w.traverse(R, foreign);
    }, /foreign/i);
    assert.throws(() => {
        return w.traverse(P, a, { maxDepth: 0 });
    }, /relation/i);
    assert.throws(() => {
        return w.findPath(R, a, a, { maxDepth: -1 });
    }, /Depth/);
    assert.throws(() => {
        return w.traverse(R, a, { direction: 'sideways' });
    }, /direction/);
    assert.throws(() => {
        return w.query(reachableTo(R, a, { maxDepth: Infinity }));
    }, /Depth/);

    const dead = w.newEntity();

    dead.destroy();
    assert.deepEqual(
        w
            .query(relatedTo(R, dead))
            .toArray(),
        [],
    );
    assert.throws(() => {
        return w.traverse(R, dead);
    }, /stale/i);
    other.dispose();
    w.dispose();
});
test('deep traversal uses iterative BFS and works across bitmap boundaries', () => {
    const R = relation();
    const w = createWorld();

    w.types.relation(R);
    w.initialize();

    const es = w.newEntities(2100);

    for (let i = 0; i < es.length - 1; i++) {
        es[i].link(R, es[i + 1]);
    }

    assert.equal(w.traverse(R, es[0]).length, 2099);
    assert.equal(w.findPath(R, es[0], es.at(-1)).length, 2100);
    assert.equal(
        w
            .query(reachableTo(R, es.at(-1)))
            .count(),
        2099,
    );
    w.dispose();
});
