import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../dist/src/index.js';

test('nested execution from an observer does not read the clock or repeat notifications', () => {
    const world = createWorld();
    let lateCalls = 0;

    world.systems.addUpdate(() => {
        return undefined;
    });
    world.systems.addLate(() => {
        lateCalls++;
    });
    world.initialize();

    const observations = [];
    const original = globalThis.performance;
    let clockReads = 0;

    try {
        globalThis.performance = {
            now: () => {
                return ++clockReads;
            },
        };
        const stop = world.systems.observeExecutions((entry) => {
            observations.push(entry);
            world.late(0);
        });

        world.update(0);
        stop();
        world.update(0);
    } finally {
        globalThis.performance = original;
        world.dispose();
    }

    assert.equal(clockReads, 2);
    assert.equal(observations.length, 1);
    assert.equal(lateCalls, 1);
});

test('registration info is cached across catalog reads and observations', () => {
    const world = createWorld();

    world.systems.addUpdate(
        () => {
            return undefined;
        },
        0,
        { name: 'Test' },
    );
    const first = world.getCatalog().systems[0];

    assert.equal(world.getCatalog().systems[0], first);
    const observations = [];
    const stop = world.systems.observeExecutions((entry) => {
        observations.push(entry);
    });

    world.initialize();
    world.update(0);
    stop();
    assert.equal(observations[0].system, first);
    world.dispose();
});
