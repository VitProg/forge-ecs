import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findPath } from '@forge-ecs/path-finding';

const graph = (rows) => {
    return (n) => {
        return rows[n].map(([to, cost, id]) => {
            return { to, cost, id };
        });
    };
};

test('parallel edges, direction, stable ties and zero cycles', () => {
    const next = graph([
        [
            [0, 0],
            [1, 8],
            [1, 1, 'fast'],
            [2, 1],
        ],
        [[3, 1]],
        [[3, 1]],
        [],
    ]);
    const p = findPath(0, 3, next);

    assert.deepEqual(p.nodes, [0, 1, 3]);
    assert.equal(p.edges[0].id, 'fast');
    assert.equal(findPath(3, 0, next).status, 'unreachable');
    assert.deepEqual(findPath(1, 1, next, { maxExpansions: 0 }), {
        status: 'found',
        cost: 0,
        nodes: [1],
        edges: [],
        expanded: 0,
    });
    assert.equal(findPath(0, 3, next, { maxExpansions: 1 }).status, 'budget-exhausted');
});

test('stale entries do not spend budget', () => {
    const next = graph([
        [
            [1, 8],
            [1, 1],
        ],
        [],
        [],
    ]);

    assert.deepEqual(findPath(0, 2, next, { maxExpansions: 2 }), {
        status: 'unreachable',
        expanded: 2,
    });
});

test('reopens a closed node for an admissible inconsistent estimate', () => {
    const next = graph([
        [
            [1, 3],
            [2, 1],
        ],
        [[3, 5]],
        [[1, 1]],
        [],
    ]);
    const p = findPath(0, 3, next, {
        heuristic: (n) => {
            return n === 2 ? 5 : 0;
        },
    });

    assert.deepEqual(p.nodes, [0, 2, 1, 3]);
    assert.equal(p.cost, 7);
    assert.equal(p.expanded, 4);
});

test('temporary closure, alternative and restoration', () => {
    const blocked = new Set();
    const next = graph([
        [
            [1, 1],
            [2, 4],
        ],
        [[3, 1]],
        [[3, 1]],
        [],
    ]);
    const search = () => {
        return findPath(0, 3, (n) => {
            return (
                next(n)
                    .filter((e) => {
                        return !blocked.has(e.to);
                    })
            );
        });
    };

    assert.equal(search().cost, 2);
    blocked.add(1);
    assert.equal(search().cost, 5);
    blocked.add(2);
    assert.equal(search().status, 'unreachable');
    blocked.clear();
    assert.equal(search().cost, 2);
});

test('reject invalid weights, estimates and limits', () => {
    for (const bad of [NaN, -1, Infinity]) {
        assert.throws(() => {
            return findPath(0, 1, graph([[[1, bad]], []]));
        }, RangeError);
        assert.throws(() => {
            return findPath(
                0,
                1,
                () => {
                    return [];
                },
                {
                    heuristic: () => {
                        return bad;
                    },
                },
            );
        }, RangeError);
    }

    assert.throws(() => {
        return findPath(
            0,
            1,
            () => {
                return [];
            },
            { maxExpansions: 1.5 },
        );
    }, RangeError);
});

test('a finite shortest path survives overflow in the cost of a competing path', () => {
    const max = Number.MAX_VALUE;
    const next = graph([
        [
            [1, max],
            [2, max],
        ],
        [[2, max]],
        [],
    ]);

    assert.deepEqual(findPath(0, 2, next), {
        status: 'found',
        nodes: [0, 2],
        edges: [{ to: 2, cost: max, id: undefined }],
        cost: max,
        expanded: 2,
    });
});

test('an overflowed A* priority does not reject a finite shortest path', () => {
    const max = Number.MAX_VALUE;
    const next = graph([
        [
            [1, max],
            [2, 1],
        ],
        [[2, max]],
        [],
    ]);
    const result = findPath(0, 2, next, {
        heuristic(node) {
            return node === 1 ? max : 0;
        },
    });

    assert.equal(result.status, 'found');
    assert.equal(result.cost, 1);
});

test('throws only when reaching the goal requires an overflowed cost', () => {
    const max = Number.MAX_VALUE;
    const next = graph([[[1, max]], [[2, max]], [], []]);

    assert.deepEqual(findPath(0, 3, next), { status: 'unreachable', expanded: 3 });
    assert.throws(() => {
        return findPath(0, 2, next);
    }, RangeError);
});

test('agrees with linear-scan Dijkstra on 100 weighted directed graphs', () => {
    let seed = 73;
    const rand = () => {
        return (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    };

    for (let trial = 0; trial < 100; trial++) {
        const rows = Array.from({ length: 12 }, () => {
            return (
                Array.from({ length: 12 }, (_, to) => {
                    return {
                        to,
                        cost: Math.floor(rand() * 10),
                    };
                })
                    .filter(() => {
                        return rand() < 0.2;
                    })
            );
        });
        const dist = rows.map(() => {
            return Infinity;
        });

        dist[0] = 0;
        const remaining = new Set(rows.keys());

        while (remaining.size) {
            const u = [...remaining].reduce((a, b) => {
                return dist[a] <= dist[b] ? a : b;
            });

            remaining.delete(u);

            for (const e of rows[u]) {
                dist[e.to] = Math.min(dist[e.to], dist[u] + e.cost);
            }
        }

        for (const goal of rows.keys()) {
            const p = findPath(0, goal, (n) => {
                return rows[n];
            });

            assert.equal(p.status, dist[goal] === Infinity ? 'unreachable' : 'found');
            assert.equal(p.cost ?? Infinity, dist[goal]);
        }
    }
});
