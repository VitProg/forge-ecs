import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld } from '@forge-ecs/core';
import { Position } from '@forge-ecs/movement';
import { createCrowdProgressObserver } from '../src/index.ts';

test('progress observer reports a sustained blockage and resets on actual movement', () => {
    const world = createWorld();

    world.types.component(Position);
    world.initialize();
    const observer = createCrowdProgressObserver(world, {
        stuckAfterSeconds: 0.3,
        minimumProgressDistance: 0.001,
    });
    const agent = world.newEntity()
        .set(Position, { x: 0, y: 0 });

    assert.equal(observer.observe(agent, 0), undefined);
    assert.equal(observer.observe(agent, 0.1), undefined);
    assert.equal(observer.observe(agent, 0.1), undefined);
    const stuck = observer.observe(agent, 0.1);

    assert.deepEqual(stuck?.gid, agent.gid);
    assert.ok((stuck?.secondsWithoutProgress ?? 0) >= 0.3);
    assert.equal(observer.observe(agent, 0.1), undefined);

    agent.ref(Position).x += 0.002;
    assert.equal(observer.observe(agent, 0.1), undefined);
    assert.equal(observer.observe(agent, 0.1), undefined);
    assert.equal(observer.observe(agent, 0.1), undefined);
    assert.ok(observer.observe(agent, 0.1));
    observer.reset();
    assert.equal(observer.observe(agent, 0.1), undefined);
    assert.equal(observer.remove(agent), true);
    assert.equal(observer.remove(agent), false);

    const staleGeneration = world.newEntity()
        .set(Position, { x: 0, y: 0 });

    observer.observe(staleGeneration, 0);
    observer.observe(staleGeneration, 0.1);
    observer.observe(staleGeneration, 0.1);
    assert.ok(observer.observe(staleGeneration, 0.1));
    world.destroy(staleGeneration);

    const replacement = world.newEntity()
        .set(Position, { x: 0, y: 0 });

    assert.notDeepEqual(replacement.gid, staleGeneration.gid);
    observer.observe(replacement, 0);
    assert.equal(observer.remove(staleGeneration), true);
    observer.observe(replacement, 0.1);
    observer.observe(replacement, 0.1);
    const replacementStuck = observer.observe(replacement, 0.1);

    assert.deepEqual(replacementStuck?.gid, replacement.gid);

    observer.clear();
    observer.observe(replacement, 0.1);
    assert.equal(observer.observe(replacement, 0.1), undefined);
    observer.dispose();
    assert.throws(() => {
        return observer.observe(replacement, 0.1);
    }, /disposed/);
    world.dispose();
});
