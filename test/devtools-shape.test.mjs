import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, createSystem, event } from '../dist/src/index.js';

test('catalog reads and profiling do not add fields to registry or entries', () => {
    const world = createWorld();

    world.systems.addUpdate(() => {
        return undefined;
    });
    world.systems.addUpdate({
        update() {
            return undefined;
        },
    });
    world.systems.addRateLimitedUpdate(2, () => {
        return undefined;
    });
    world.systems.addEventReceiver(event(), () => {
        return undefined;
    });
    world.systems.addCallOnce(() => {
        return undefined;
    });
    world.systems.addUpdate(
        createSystem(
            () => {
                return undefined;
            },
            { name: 'Named' },
        ),
    );
    const registry = world.systems;
    const registryKeys = Reflect.ownKeys(registry);
    const entry = registry.entries[0];
    const entryKeys = Reflect.ownKeys(entry);
    const baselineKeys = [
        'phase',
        'order',
        'sequence',
        'system',
        'attempted',
        'destroyed',
    ];

    assert.deepEqual(entryKeys, baselineKeys);

    for (const registered of registry.entries) {
        assert.deepEqual(Reflect.ownKeys(registered), baselineKeys);
    }

    world.getCatalog();
    const stop = registry.observeExecutions(() => {
        return undefined;
    });

    world.initialize();
    world.update(0);
    stop();
    assert.deepEqual(Reflect.ownKeys(registry), registryKeys);
    assert.deepEqual(Reflect.ownKeys(entry), entryKeys);

    for (const registered of registry.entries) {
        assert.deepEqual(Reflect.ownKeys(registered), baselineKeys);
    }

    world.dispose();
});
