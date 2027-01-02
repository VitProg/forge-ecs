import assert from 'node:assert/strict';
import test from 'node:test';
import { component, createWorld } from '@forge-ecs/core';
import { createSpatialIndex } from '@forge-ecs/spatial';
import { sweepCircleCircle } from '../dist/src/geometry-2d.js';
import {
    collectSweptCircleCandidates,
    contactGidFromEntityGid,
} from '../dist/src/spatial-2d.js';

function createHarness(definitions, cellSize = 2) {
    const Position = component(() => {
        return { x: 0, y: 0 };
    });
    const world = createWorld();

    world.types.component(Position);
    world.initialize();
    const entities = definitions.map(({ x, y }) => {
        return (
            world.newEntity()
                .set(Position, { x, y })
        );
    });
    const spatial = createSpatialIndex(world, {
        position: Position,
        readPosition: (position) => {
            return position;
        },
        cellSize,
    });

    spatial.updateMany(entities);
    const bodies = definitions.map((definition, index) => {
        return {
            entity: entities[index],
            circle: {
                center: { x: definition.x, y: definition.y },
                radius: definition.radius,
            },
            delta: definition.delta,
        };
    });

    return { world, spatial, bodies, entities };
}

function pairKey(a, b) {
    const left = `${a.entity.gid.epoch}:${a.entity.gid.id}:${a.entity.gid.generation}`;
    const right = `${b.entity.gid.epoch}:${b.entity.gid.id}:${b.entity.gid.generation}`;

    return left < right ? `${left}>${right}` : `${right}>${left}`;
}

function verifyAgainstBruteForce(definitions, bounds) {
    const harness = createHarness(definitions);
    const candidates = collectSweptCircleCandidates(
        harness.world,
        harness.spatial,
        harness.bodies,
        bounds,
    );
    const candidateKeys = new Set(
        candidates.map(({ a, b }) => {
            return pairKey(a, b);
        }),
    );
    const hits = [];

    for (let first = 0; first < harness.bodies.length; first += 1) {
        for (let second = first + 1; second < harness.bodies.length; second += 1) {
            const a = harness.bodies[first];
            const b = harness.bodies[second];

            if (sweepCircleCircle(a.circle, a.delta, b.circle, b.delta)) {
                hits.push(pairKey(a, b));
            }
        }
    }

    for (const hit of hits) {
        assert.ok(candidateKeys.has(hit), `missing brute-force hit ${hit}`);
    }

    harness.spatial.dispose();
    harness.world.dispose();

    return { candidates, hits };
}

test('spatial broadphase includes exact tangency and uses circle sizes', () => {
    const definitions = [
        { x: 0, y: 0, radius: 1, delta: { x: 4, y: 0 } },
        { x: 6, y: 0, radius: 1, delta: { x: 0, y: 0 } },
        { x: 40, y: 0, radius: 20, delta: { x: 0, y: 0 } },
        { x: 61, y: 0, radius: 2, delta: { x: 0, y: 0 } },
    ];
    const { candidates, hits } = verifyAgainstBruteForce(definitions, {
        maxTargetRadius: 20,
        maxTargetDisplacement: 4,
    });

    assert.ok(hits.length >= 2);
    assert.ok(candidates.length >= hits.length);
});

test('opposite and fast target movement are covered by the relative displacement bound', () => {
    const definitions = [
        { x: -5, y: 0, radius: 0.25, delta: { x: 10, y: 0 } },
        { x: 5, y: 0, radius: 0.25, delta: { x: -10, y: 0 } },
        { x: 30, y: 3, radius: 1, delta: { x: -29, y: -3 } },
        { x: 0, y: 3, radius: 1, delta: { x: 0, y: 0 } },
    ];
    const { candidates, hits } = verifyAgainstBruteForce(definitions, {
        maxTargetRadius: 1,
        maxTargetDisplacement: Math.hypot(29, 3),
    });

    assert.ok(hits.length >= 2);
    assert.ok(candidates.length >= hits.length);
});

test('large radii and negative coordinates match the brute-force sweep oracle', () => {
    const definitions = [
        { x: -30, y: -4, radius: 12, delta: { x: 0, y: 0 } },
        { x: -7, y: -4, radius: 12, delta: { x: 0, y: 0 } },
        { x: -50, y: 13, radius: 1, delta: { x: 8, y: -20 } },
        { x: -38, y: -2, radius: 3, delta: { x: 0, y: 0 } },
    ];

    verifyAgainstBruteForce(definitions, {
        maxTargetRadius: 12,
        maxTargetDisplacement: Math.hypot(8, 20),
    });
});

test('adapter rejects duplicate, stale, out-of-bounds, and foreign-world inputs', () => {
    const first = createHarness([{ x: 0, y: 0, radius: 1, delta: { x: 0, y: 0 } }]);

    assert.throws(() => {
        return collectSweptCircleCandidates(
            first.world,
            first.spatial,
            [first.bodies[0], first.bodies[0]],
            { maxTargetRadius: 1, maxTargetDisplacement: 0 },
        );
    }, /Duplicate spatial contact body/);
    assert.throws(() => {
        return collectSweptCircleCandidates(
            first.world,
            first.spatial,
            [{ ...first.bodies[0], delta: { x: 2, y: 0 } }],
            { maxTargetRadius: 1, maxTargetDisplacement: 1 },
        );
    }, /exceeds maxTargetDisplacement/);
    const second = createHarness([{ x: 0, y: 0, radius: 1, delta: { x: 0, y: 0 } }]);

    assert.throws(() => {
        return collectSweptCircleCandidates(
            first.world,
            first.spatial,
            [second.bodies[0]],
            { maxTargetRadius: 1, maxTargetDisplacement: 0 },
        );
    }, /another World/);
    assert.deepEqual(
        contactGidFromEntityGid(first.entities[0].gid),
        first.entities[0].gid,
    );
    first.spatial.dispose();
    first.world.dispose();
    second.spatial.dispose();
    second.world.dispose();
});
