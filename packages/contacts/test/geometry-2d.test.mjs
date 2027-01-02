import test from 'node:test';
import assert from 'node:assert/strict';
import {
    aabbsOverlap,
    circleAabbOverlap,
    circlesOverlap,
    sweepCircleCircle,
} from '../dist/src/index.js';

test('circle and AABB overlap include exact tangency and reject separation', () => {
    assert.equal(
        circlesOverlap(
            { center: { x: 0, y: 0 }, radius: 1 },
            { center: { x: 2, y: 0 }, radius: 1 },
        ),
        true,
    );
    assert.equal(
        circlesOverlap(
            { center: { x: 0, y: 0 }, radius: 1 },
            { center: { x: 2.01, y: 0 }, radius: 1 },
        ),
        false,
    );
    assert.equal(
        circleAabbOverlap(
            { center: { x: 2, y: 0 }, radius: 1 },
            { min: { x: 0, y: -1 }, max: { x: 1, y: 1 } },
        ),
        true,
    );
    assert.equal(
        aabbsOverlap(
            { min: { x: 0, y: 0 }, max: { x: 1, y: 1 } },
            { min: { x: 1, y: 0 }, max: { x: 2, y: 1 } },
        ),
        true,
    );
});

test('relative-motion sweep reports normalized first contact', () => {
    const hit = sweepCircleCircle(
        { center: { x: 0, y: 0 }, radius: 0.5 },
        { x: 10, y: 0 },
        { center: { x: 5, y: 0 }, radius: 0.5 },
        { x: -1, y: 0 },
    );

    assert.ok(hit);
    assert.equal(hit.toi, 4 / 11);
    assert.equal(hit.normal.x, -1);
    assert.ok(Math.abs(hit.normal.x + 1) < 1e-12);
    assert.equal(
        sweepCircleCircle(
            { center: { x: 0, y: 0 }, radius: 1 },
            { x: 0, y: 0 },
            { center: { x: 5, y: 0 }, radius: 1 },
        ),
        undefined,
    );
});

test('coincident circle centers produce a deterministic finite normal', () => {
    const hit = sweepCircleCircle(
        { center: { x: 0, y: 0 }, radius: 1 },
        { x: 0, y: 0 },
        { center: { x: 0, y: 0 }, radius: 1 },
    );

    assert.deepEqual(hit.normal, { x: 1, y: 0 });
});
