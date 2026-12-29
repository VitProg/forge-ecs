import assert from 'node:assert/strict';
import test from 'node:test';
import { createChain2D, MAX_SOLVER_ITERATIONS } from '../dist/src/index.js';

const PI = Math.PI;

function chainFrom(segments, base = { x: 0, y: 0 }, baseDirection = { x: 1, y: 0 }) {
    return createChain2D({ base, baseDirection, segments });
}

function distance(first, second) {
    return Math.hypot(second.x - first.x, second.y - first.y);
}

function signedAngleDifference(first, second) {
    let value = (second - first + PI) % (2 * PI);

    if (value < 0) {
        value += 2 * PI;
    }

    return value - PI;
}

function assertGeometry(chain, segments, expectedBase, baseDirection = { x: 1, y: 0 }) {
    const base = chain.getJoint(0);

    assert.ok(Math.abs(base.x - expectedBase.x) < 1e-9);
    assert.ok(Math.abs(base.y - expectedBase.y) < 1e-9);
    assert.ok(Number.isFinite(base.x));
    assert.ok(Number.isFinite(base.y));

    let previousAngle = Math.atan2(baseDirection.y, baseDirection.x);

    for (let index = 0; index < segments.length; index += 1) {
        const first = chain.getJoint(index);
        const second = chain.getJoint(index + 1);
        const linkLength = distance(first, second);

        assert.ok(Math.abs(linkLength - segments[index].length) < 1e-8);
        assert.ok(Number.isFinite(second.x));
        assert.ok(Number.isFinite(second.y));

        const angle = Math.atan2(second.y - first.y, second.x - first.x);
        const relativeAngle = signedAngleDifference(previousAngle, angle);

        assert.ok(relativeAngle >= segments[index].minAngle - 1e-8);
        assert.ok(relativeAngle <= segments[index].maxAngle + 1e-8);
        previousAngle = angle;
    }
}

test('solves a reachable two-link target from a collinear initial pose', () => {
    const segments = [
        { length: 1, minAngle: -PI, maxAngle: PI },
        { length: 1, minAngle: -PI, maxAngle: PI },
    ];
    const chain = chainFrom(segments);
    const result = chain.solve({ x: 1, y: 1 });

    assert.equal(chain.segmentCount, 2);
    assert.equal(chain.jointCount, 3);
    assert.equal(result.reached, true);
    assert.ok(result.error <= 1e-4);
    assert.ok(result.iterations <= 24);
    assertGeometry(chain, segments, { x: 0, y: 0 });
});

test('keeps the anchored base, configured lengths, and relative angle limits', () => {
    const segments = [
        { length: 1.2, minAngle: -0.2, maxAngle: 0.25 },
        { length: 0.8, minAngle: -0.35, maxAngle: 0.4 },
        { length: 0.6, minAngle: -0.15, maxAngle: 0.2 },
    ];
    const base = { x: 2, y: -3 };
    const chain = chainFrom(segments, base);

    chain.solve({ x: 2.2, y: 0.8 }, { maxIterations: 64, tolerance: 1e-6 });
    assertGeometry(chain, segments, base);
});

test('reports reached state, error, and the bounded iteration budget', () => {
    const chain = chainFrom([
        { length: 1, minAngle: -PI, maxAngle: PI },
        { length: 1, minAngle: -PI, maxAngle: PI },
    ]);
    const nearbyResult = chain.solve(
        { x: 1, y: 1 },
        { maxIterations: 32, tolerance: 1e-5 },
    );

    assert.equal(nearbyResult.reached, true);
    assert.ok(nearbyResult.error <= 1e-5);
    assert.ok(nearbyResult.iterations <= 32);

    const limitedResult = chain.solve(
        { x: -0.4, y: 1.2 },
        { maxIterations: 1, tolerance: 0 },
    );

    assert.equal(limitedResult.iterations, 1);
    assert.equal(limitedResult.reached, limitedResult.error === 0);
});

test('returns finite state for unreachable and zero-distance targets', () => {
    const segments = [
        { length: 1, minAngle: -PI, maxAngle: PI },
        { length: 1, minAngle: -PI, maxAngle: PI },
    ];
    const chain = chainFrom(segments);
    const unreachable = chain.solve({ x: 100, y: -20 }, { maxIterations: 12 });

    assert.equal(unreachable.reached, false);
    assert.equal(unreachable.iterations, 12);
    assert.ok(Number.isFinite(unreachable.error));
    assertGeometry(chain, segments, { x: 0, y: 0 });

    const zeroDistance = chain.solve({ x: 0, y: 0 }, { maxIterations: 32 });

    assert.ok(Number.isFinite(zeroDistance.error));
    assertGeometry(chain, segments, { x: 0, y: 0 });
});

test('supports one link and a zero-segment anchored point', () => {
    const singleLink = chainFrom([{ length: 2, minAngle: -PI, maxAngle: PI }]);
    const singleResult = singleLink.solve({ x: 0, y: 2 });

    assert.equal(singleResult.reached, true);
    assert.ok(singleResult.error < 1e-4);
    assertGeometry(singleLink, [{ length: 2, minAngle: -PI, maxAngle: PI }], {
        x: 0,
        y: 0,
    });

    const pointChain = chainFrom([]);
    const pointResult = pointChain.solve({ x: 0, y: 0 });

    assert.equal(pointChain.jointCount, 1);
    assert.equal(pointChain.segmentCount, 0);
    assert.equal(pointResult.reached, true);
    assert.equal(pointResult.iterations, 0);
});

test('copies the configuration and returns caller-owned joint and result snapshots', () => {
    const base = { x: 3, y: 4 };
    const direction = { x: 5, y: 0 };
    const firstSegment = { length: 1, minAngle: -PI, maxAngle: PI };
    const segmentList = [firstSegment];
    const chain = chainFrom(segmentList, base, direction);
    const firstJointSnapshot = chain.getJoint(0);

    base.x = 50;
    direction.y = 7;
    firstSegment.length = 9;
    segmentList.length = 0;
    firstJointSnapshot.x = 100;

    assert.equal(chain.getJoint(0).x, 3);
    assert.equal(chain.segmentCount, 1);
    assert.equal(distance(chain.getJoint(0), chain.getJoint(1)), 1);

    const previousResult = chain.solve({ x: 3, y: 5 });
    const previousSnapshot = { ...previousResult };

    chain.solve({ x: 2, y: 4 });
    assert.deepEqual(previousResult, previousSnapshot);
    assert.notEqual(chain.getJoint(0), chain.getJoint(0));
});

test('moves the base without losing the pose and solves a later target', () => {
    const segments = [
        { length: 1, minAngle: -PI, maxAngle: PI },
        { length: 1, minAngle: -PI, maxAngle: PI },
    ];
    const chain = chainFrom(segments);

    chain.solve({ x: 1, y: 1 });
    chain.setBase({ x: -5, y: 3 });
    assertGeometry(chain, segments, { x: -5, y: 3 });

    const result = chain.solve({ x: -4, y: 4 });

    assert.equal(result.reached, true);
    assertGeometry(chain, segments, { x: -5, y: 3 });
});

test('rejects invalid geometry and solver options before changing the pose', () => {
    assert.throws(() => {
        return chainFrom([], { x: Number.NaN, y: 0 });
    }, RangeError);
    assert.throws(() => {
        return chainFrom([], { x: 0, y: 0 }, { x: 0, y: 0 });
    }, RangeError);
    assert.throws(() => {
        return chainFrom([{ length: 0, minAngle: -1, maxAngle: 1 }]);
    }, RangeError);
    assert.throws(() => {
        return chainFrom([{ length: -1, minAngle: -1, maxAngle: 1 }]);
    }, RangeError);
    assert.throws(() => {
        return chainFrom([{ length: 1, minAngle: Number.NaN, maxAngle: 1 }]);
    }, RangeError);
    assert.throws(() => {
        return chainFrom([{ length: 1, minAngle: 1, maxAngle: -1 }]);
    }, RangeError);
    assert.throws(() => {
        return chainFrom([{ length: 1, minAngle: -4, maxAngle: 1 }]);
    }, RangeError);

    const chain = chainFrom([{ length: 1, minAngle: -PI, maxAngle: PI }]);
    const priorJoint = chain.getJoint(1);

    assert.throws(() => {
        return chain.solve({ x: Number.POSITIVE_INFINITY, y: 0 });
    }, RangeError);
    assert.throws(() => {
        return chain.solve({ x: 1, y: 0 }, { maxIterations: 0 });
    }, RangeError);
    assert.throws(() => {
        return chain.solve({ x: 1, y: 0 }, { maxIterations: 1.5 });
    }, RangeError);
    assert.throws(() => {
        return chain.solve({ x: 1, y: 0 }, { maxIterations: MAX_SOLVER_ITERATIONS + 1 });
    }, RangeError);
    assert.throws(() => {
        return chain.solve({ x: 1, y: 0 }, { tolerance: -1 });
    }, RangeError);
    assert.throws(() => {
        return chain.getJoint(-1);
    }, RangeError);
    assert.throws(() => {
        return chain.getJoint(2);
    }, RangeError);
    assert.deepEqual(chain.getJoint(1), priorJoint);
});

test('rejects finite but unrepresentable link poses without changing the chain', () => {
    const segment = { length: 0.1, minAngle: -PI, maxAngle: PI };

    assert.throws(() => {
        return chainFrom([segment], { x: Number.MAX_SAFE_INTEGER, y: 0 });
    }, RangeError);

    assert.throws(() => {
        return chainFrom([
            { length: Number.MAX_SAFE_INTEGER, minAngle: 0, maxAngle: 0 },
            { length: Number.MAX_SAFE_INTEGER, minAngle: 0, maxAngle: 0 },
        ]);
    }, RangeError);

    const chain = chainFrom([segment]);
    const priorBase = chain.base;
    const priorJoint = chain.getJoint(1);

    assert.throws(() => {
        return chain.setBase({ x: Number.MAX_SAFE_INTEGER, y: 0 });
    }, RangeError);
    assert.deepEqual(chain.base, priorBase);
    assert.deepEqual(chain.getJoint(1), priorJoint);
});

test('accepts small positive links and useful large coordinate magnitudes', () => {
    const tinyChain = chainFrom([{ length: 1e-8, minAngle: -PI, maxAngle: PI }]);

    assert.ok(Number.isFinite(tinyChain.getJoint(1).x));
    assert.ok(
        Math.abs(distance(tinyChain.getJoint(0), tinyChain.getJoint(1)) - 1e-8) < 1e-15,
    );

    const largeChain = chainFrom([{ length: 1, minAngle: -PI, maxAngle: PI }], {
        x: 1e8,
        y: -1e8,
    });

    assertGeometry(largeChain, [{ length: 1, minAngle: -PI, maxAngle: PI }], {
        x: 1e8,
        y: -1e8,
    });
});

test('reports a geometrically reachable target outside constrained joint limits', () => {
    const segments = [{ length: 1, minAngle: -0.1, maxAngle: 0.1 }];
    const chain = chainFrom(segments);
    const result = chain.solve({ x: 0, y: 1 }, { maxIterations: 32, tolerance: 1e-6 });

    assert.equal(result.reached, false);
    assert.ok(result.error > 0.5);
    assertGeometry(chain, segments, { x: 0, y: 0 });
});

test('treats the signed half-turn as equivalent at the angle-limit boundary', () => {
    const chain = chainFrom([{ length: 1, minAngle: 0, maxAngle: PI }]);
    const result = chain.solve({ x: -1, y: 0 }, { tolerance: 1e-8 });

    assert.equal(result.reached, true);
    assert.ok(result.error <= 1e-8);
    assert.ok(Math.abs(chain.getJoint(1).x + 1) <= 1e-8);
});

test('maintains finite geometric invariants for deterministic random targets', () => {
    let randomState = 0x1234abcd;
    const nextRandom = () => {
        randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;

        return randomState / 0x100000000;
    };
    const segments = Array.from({ length: 12 }, (_, index) => {
        const reach = 0.15 + nextRandom() * 0.4;
        const halfRange = 0.3 + nextRandom() * 1.2;

        return {
            length: reach,
            minAngle: -halfRange,
            maxAngle: halfRange,
        };
    });
    const base = { x: -2.5, y: 1.25 };
    const chain = chainFrom(segments, base, { x: 2, y: 3 });

    for (let sample = 0; sample < 80; sample += 1) {
        const target = {
            x: base.x + (nextRandom() - 0.5) * 8,
            y: base.y + (nextRandom() - 0.5) * 8,
        };
        const result = chain.solve(target, { maxIterations: 48, tolerance: 1e-5 });

        assert.ok(Number.isFinite(result.error));
        assert.ok(result.iterations <= 48);
        assertGeometry(chain, segments, base, { x: 2, y: 3 });
    }
});
