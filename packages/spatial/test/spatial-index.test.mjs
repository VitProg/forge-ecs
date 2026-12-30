import assert from 'node:assert/strict';
import test from 'node:test';
import { component, createWorld, tag } from '@forge-ecs/core';
import { createSpatialIndex } from '../dist/src/index.js';

function createHarness(options = {}) {
    const Position = component(() => {
        return {
            x: 0,
            y: 0,
        };
    });
    const Hostile = tag({ name: 'Hostile' });
    const Pickup = tag({ name: 'Pickup' });
    const ecs = createWorld();

    ecs.types
        .component(Position)
        .tag(Hostile)
        .tag(Pickup);
    ecs.initialize();

    let readerCalls = 0;
    const spatial = createSpatialIndex(ecs, {
        position: Position,
        readPosition(position) {
            readerCalls += 1;

            if (options.readPosition) {
                return options.readPosition(position);
            }

            return {
                x: position.x,
                y: position.y,
            };
        },
        cellSize: options.cellSize ?? 10,
        maxCellsPerQuery: options.maxCellsPerQuery,
    });

    return {
        ecs,
        Position,
        Hostile,
        Pickup,
        spatial,
        getReaderCalls() {
            return readerCalls;
        },
    };
}

function createEntity(harness, x, y, tags = []) {
    const entity = harness.ecs
        .newEntity()
        .set(harness.Position, { x, y });

    for (const tagDescriptor of tags) {
        entity.setTag(tagDescriptor);
    }

    return entity;
}

function distance(left, right) {
    return Math.hypot(left.x - right.x, left.y - right.y);
}

test('radius queries include boundaries, handle zero radius, and use all-of tags', () => {
    const harness = createHarness();
    const { spatial, Hostile, Pickup } = harness;
    const origin = createEntity(harness, 0, 0, [Hostile, Pickup]);
    const boundary = createEntity(harness, 3, 4, [Hostile]);
    const outside = createEntity(harness, 3, 4.0001, [Hostile]);

    for (const entity of [origin, boundary, outside]) {
        spatial.update(entity);
    }

    const hostileHits = spatial.queryRadius({ x: 0, y: 0 }, 5, {
        allTags: [Hostile],
    });
    const bothTags = spatial.queryRadius({ x: 0, y: 0 }, 5, {
        allTags: [Hostile, Pickup],
    });

    assert.equal(spatial.queryRadius({ x: 0, y: 0 }, 0)[0], origin);
    assert.deepEqual(new Set(hostileHits), new Set([origin, boundary]));
    assert.deepEqual(bothTags, [origin]);
    assert.equal(spatial.anyInRadius({ x: 0, y: 0 }, 0), true);
    assert.equal(
        spatial.anyInRadius({ x: 0, y: 0 }, 5, { allTags: [Hostile, Pickup] }),
        true,
    );
    assert.equal(
        spatial.anyInRadius({ x: 0, y: 0 }, 5, {
            allTags: [Hostile, Pickup],
            exclude: origin,
        }),
        false,
    );
    assert.equal(spatial.nearest({ x: 0, y: 0 }, 5), origin);

    spatial.dispose();
    harness.ecs.dispose();
});

test('bulk upserts and reusable buffers expose broadphase candidates and exact matches', () => {
    const harness = createHarness({ cellSize: 1 });
    const { spatial, Hostile } = harness;
    const exact = createEntity(harness, 0.5, 0.5, [Hostile]);
    const cornerCandidate = createEntity(harness, 1.4, 1.4, [Hostile]);
    const far = createEntity(harness, 4, 4, [Hostile]);

    spatial.updateMany([exact, cornerCandidate, far]);

    const target = [far];

    assert.strictEqual(
        spatial.queryCandidatesInto({ x: 0.5, y: 0.5 }, 1, target, {
            allTags: [Hostile],
        }),
        target,
    );
    assert.deepEqual(new Set(target), new Set([exact, cornerCandidate]));
    assert.deepEqual(
        spatial.queryRadiusInto({ x: 0.5, y: 0.5 }, 1, target, { allTags: [Hostile] }),
        [exact],
    );

    harness.ecs.destroy(cornerCandidate);
    spatial.queryCandidatesInto({ x: 0.5, y: 0.5 }, 1, target);
    assert.deepEqual(target, [exact]);
    spatial.dispose();
    harness.ecs.dispose();
});

test('destructured updateMany keeps its index binding', () => {
    const harness = createHarness();
    const entity = createEntity(harness, -2, 4);
    const { updateMany } = harness.spatial;

    updateMany([entity]);

    assert.deepEqual(harness.spatial.queryRadius({ x: -2, y: 4 }, 0), [entity]);
    harness.spatial.dispose();
    harness.ecs.dispose();
});

test('removing a position component does not implicitly remove its cached index entry', () => {
    const harness = createHarness();
    const entity = createEntity(harness, 2, 3);

    harness.spatial.update(entity);

    entity.delete(harness.Position);

    assert.deepEqual(harness.spatial.queryRadius({ x: 2, y: 3 }, 0), [entity]);
    assert.equal(harness.spatial.remove(entity), true);
    assert.deepEqual(harness.spatial.queryRadius({ x: 2, y: 3 }, 0), []);
    harness.spatial.dispose();
    harness.ecs.dispose();
});

test('bulk upserts preserve single-world and stale-entity guards', () => {
    const harness = createHarness();
    const foreign = createHarness();
    const live = createEntity(harness, 1, 1);
    const other = createEntity(foreign, 1, 1);

    harness.spatial.updateMany([live]);
    assert.throws(() => {
        return harness.spatial.updateMany([other]);
    }, /stale or foreign/);
    assert.throws(() => {
        return harness.spatial.updateMany([live, other]);
    }, /stale or foreign/);
    assert.deepEqual(harness.spatial.queryRadius({ x: 1, y: 1 }, 0), [live]);
    harness.ecs.destroy(live);
    assert.throws(() => {
        return harness.spatial.updateMany([live]);
    }, /stale or foreign/);
    harness.spatial.dispose();
    foreign.spatial.dispose();
    harness.ecs.dispose();
    foreign.ecs.dispose();
});

test('negative cells, movement, remove, and result ownership are correct', () => {
    const harness = createHarness({ cellSize: 4 });
    const { spatial, Position } = harness;
    const entity = createEntity(harness, -4, -4);

    spatial.update(entity);

    const first = spatial.queryRadius({ x: -4, y: -4 }, 0);

    assert.deepEqual(first, [entity]);

    entity.ref(Position).x = 40;
    spatial.update(entity);
    const second = spatial.queryRadius({ x: 40, y: -4 }, 0);

    assert.deepEqual(first, [entity]);
    assert.deepEqual(second, [entity]);
    assert.equal(spatial.queryRadius({ x: -4, y: -4 }, 0).length, 0);
    assert.equal(spatial.remove(entity), true);
    assert.equal(spatial.remove(entity), false);

    spatial.dispose();
    harness.ecs.dispose();
});

test('nearest and radius queries match a brute-force oracle across randomized moves', () => {
    const harness = createHarness({ cellSize: 7 });
    const { spatial, Position, Hostile } = harness;
    const entities = [];
    let seed = 0x1234abcd;
    const random = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;

        return seed / 0x1_0000_0000;
    };

    for (let index = 0; index < 80; index += 1) {
        const x = (random() - 0.5) * 400;
        const y = (random() - 0.5) * 400;
        const entity = createEntity(harness, x, y, index % 2 === 0 ? [Hostile] : []);

        entities.push(entity);
        spatial.update(entity);
    }

    for (let step = 0; step < 160; step += 1) {
        const entity = entities[Math.floor(random() * entities.length)];
        const position = entity.ref(Position);

        position.x = (random() - 0.5) * 400;
        position.y = (random() - 0.5) * 400;
        spatial.update(entity);

        const center = {
            x: (random() - 0.5) * 200,
            y: (random() - 0.5) * 200,
        };
        const radius = random() * 100;
        const expected = entities.filter((candidate) => {
            return (
                candidate.has(Hostile) &&
                distance(candidate.read(Position), center) <= radius
            );
        });
        const actual = spatial.queryRadius(center, radius, { allTags: [Hostile] });

        assert.deepEqual(new Set(actual), new Set(expected));

        const expectedNearest = expected.reduce((best, candidate) => {
            if (!best) {
                return candidate;
            }

            return distance(candidate.read(Position), center) <
                distance(best.read(Position), center)
                ? candidate
                : best;
        }, undefined);
        const actualNearest = spatial.nearest(center, radius, { allTags: [Hostile] });

        if (expectedNearest) {
            assert.ok(actualNearest);
            assert.equal(
                distance(actualNearest.read(Position), center),
                distance(expectedNearest.read(Position), center),
            );
        } else {
            assert.equal(actualNearest, undefined);
        }
    }

    spatial.dispose();
    harness.ecs.dispose();
});

test('invalid updates preserve the previous record and read position exactly once', () => {
    let invalid = false;
    const harness = createHarness({
        readPosition(position) {
            if (invalid) {
                return {
                    x: Number.NaN,
                    y: position.y,
                };
            }

            return {
                x: position.x,

                y: position.y,
            };
        },
    });
    const entity = createEntity(harness, 2, 3);

    harness.spatial.update(entity);
    assert.equal(harness.getReaderCalls(), 1);
    entity.ref(harness.Position).x = 20;
    invalid = true;
    assert.throws(() => {
        harness.spatial.update(entity);
    }, TypeError);
    assert.deepEqual(harness.spatial.queryRadius({ x: 2, y: 3 }, 0), [entity]);
    assert.equal(harness.getReaderCalls(), 2);

    harness.spatial.dispose();
    harness.ecs.dispose();
});

test('query limits, invalid bounds, and numeric overflow are rejected safely', () => {
    const harness = createHarness({ cellSize: 1, maxCellsPerQuery: 9 });
    const entity = createEntity(harness, 0, 0);

    harness.spatial.update(entity);
    assert.throws(() => {
        harness.spatial.queryRadius({ x: 0, y: 0 }, 2);
    }, RangeError);
    assert.throws(() => {
        harness.spatial.queryRadius({ x: Number.MAX_VALUE, y: 0 }, 1);
    }, RangeError);
    assert.throws(() => {
        harness.spatial.queryRadius({ x: 0, y: 0 }, Number.MAX_VALUE);
    }, RangeError);
    assert.throws(() => {
        harness.spatial.queryRadius({ x: 0, y: 0 }, -1);
    }, RangeError);
    assert.throws(() => {
        harness.spatial.queryRadius({ x: Number.NaN, y: 0 }, 1);
    }, TypeError);

    harness.spatial.dispose();
    harness.ecs.dispose();
});
test('remove respects world and generation identity across slot reuse and reset', () => {
    const harness = createHarness();
    const foreign = createHarness();
    const oldEntity = createEntity(harness, 0, 0);
    const foreignEntity = createEntity(foreign, 0, 0);

    harness.spatial.update(oldEntity);
    assert.equal(harness.spatial.remove(foreignEntity), false);
    assert.deepEqual(harness.spatial.queryRadius({ x: 0, y: 0 }, 0), [oldEntity]);

    harness.ecs.destroy(oldEntity);
    const replacement = createEntity(harness, 4, 0);

    harness.spatial.update(replacement);
    assert.equal(harness.spatial.remove(oldEntity), true);
    assert.deepEqual(harness.spatial.queryRadius({ x: 4, y: 0 }, 0), [replacement]);

    harness.ecs.reset();
    const afterReset = createEntity(harness, -8, 0);

    harness.spatial.update(afterReset);
    assert.deepEqual(harness.spatial.queryRadius({ x: -8, y: 0 }, 0), [afterReset]);
    assert.equal(harness.spatial.remove(oldEntity), false);

    harness.spatial.clear();
    assert.equal(harness.spatial.queryRadius({ x: -8, y: 0 }, 0).length, 0);
    harness.spatial.update(afterReset);
    assert.deepEqual(harness.spatial.queryRadius({ x: -8, y: 0 }, 0), [afterReset]);

    harness.spatial.dispose();
    foreign.spatial.dispose();
    harness.ecs.dispose();
    foreign.ecs.dispose();
});

test('reader reentrancy is rejected and dispose closes the index', () => {
    let spatial;
    let reenter = false;
    const harness = createHarness({
        readPosition(position) {
            if (reenter) {
                spatial.clear();
            }

            return {
                x: position.x,

                y: position.y,
            };
        },
    });

    spatial = harness.spatial;
    const entity = createEntity(harness, 1, 1);

    spatial.update(entity);
    reenter = true;
    entity.ref(harness.Position).x = 2;
    assert.throws(() => {
        spatial.update(entity);
    }, /cannot be re-entered/);
    reenter = false;
    assert.deepEqual(spatial.queryRadius({ x: 1, y: 1 }, 0), [entity]);

    spatial.dispose();
    spatial.dispose();
    assert.throws(() => {
        spatial.queryRadius({ x: 1, y: 1 }, 0);
    }, /disposed/);
    assert.throws(() => {
        spatial.clear();
    }, /disposed/);

    harness.ecs.dispose();
});

test('a reader that resets the world cannot add a stale record', () => {
    let resetOnRead = false;
    const harness = createHarness({
        readPosition(position) {
            if (resetOnRead) {
                harness.ecs.reset();
            }

            return {
                x: position.x,

                y: position.y,
            };
        },
    });
    const entity = createEntity(harness, 3, 3);

    resetOnRead = true;
    assert.throws(() => {
        harness.spatial.update(entity);
    }, /became stale/);
    resetOnRead = false;
    assert.equal(harness.spatial.queryRadius({ x: 3, y: 3 }, 0).length, 0);

    harness.spatial.dispose();
    harness.ecs.dispose();
});

test('configuration values are captured when the index is created', () => {
    const Position = component(() => {
        return {
            x: 0,
            y: 0,
        };
    });
    const ecs = createWorld();
    const configuration = {
        position: Position,
        cellSize: 4,
        readPosition(value) {
            return {
                x: value.x,
                y: value.y,
            };
        },
    };

    ecs.types
        .component(Position);
    ecs.initialize();
    const spatial = createSpatialIndex(ecs, configuration);
    const entity = ecs
        .newEntity()
        .set(Position, { x: 12, y: 0 });

    configuration.cellSize = 100;
    spatial.update(entity);
    assert.deepEqual(spatial.queryRadius({ x: 12, y: 0 }, 0), [entity]);

    spatial.dispose();
    ecs.dispose();
});

test('tag membership is read live after an index update', () => {
    const harness = createHarness();
    const entity = createEntity(harness, 2, 2);

    harness.spatial.update(entity);
    assert.equal(
        harness.spatial.queryRadius({ x: 2, y: 2 }, 0, { allTags: [harness.Hostile] })
            .length,
        0,
    );

    entity.setTag(harness.Hostile);
    assert.deepEqual(
        harness.spatial.queryRadius({ x: 2, y: 2 }, 0, { allTags: [harness.Hostile] }),
        [entity],
    );

    entity.delete(harness.Hostile);
    assert.equal(
        harness.spatial.queryRadius({ x: 2, y: 2 }, 0, { allTags: [harness.Hostile] })
            .length,
        0,
    );

    harness.spatial.dispose();
    harness.ecs.dispose();
});

test('hypot distance checks do not include points outside a huge-radius circle', () => {
    const harness = createHarness({ cellSize: 1e200 });
    const inside = createEntity(harness, 5e199, 5e199);
    const outside = createEntity(harness, 9e199, 9e199);

    harness.spatial.update(inside);
    harness.spatial.update(outside);

    const result = harness.spatial.queryRadius({ x: 0, y: 0 }, 1e200);

    assert.deepEqual(result, [inside]);
    assert.equal(harness.spatial.anyInRadius({ x: 0, y: 0 }, 1e200), true);
    assert.equal(harness.spatial.nearest({ x: 0, y: 0 }, 1e200), inside);

    harness.spatial.dispose();
    harness.ecs.dispose();
});
