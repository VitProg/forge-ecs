import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld } from '@forge-ecs/core';
import { Jobs } from '@forge-ecs/jobs';
import { createJobsEcs } from '@forge-ecs/jobs/ecs';

const workerId = (entity) => {
    return entity.id;
};

test('requeues on entity deletion and refuses a token from the previous lifetime', () => {
    const world = createWorld();
    const queue = new Jobs();
    const adapter = createJobsEcs(world, queue, { workerId });
    const first = world.newEntity();
    const id = queue.enqueue('repair');
    const stale = adapter.claim(id, first);

    assert.ok(stale);
    first.destroy();
    assert.equal(queue.status(id), 'queued');
    assert.equal(adapter.complete(stale), false);
    const next = adapter.claim(id, world.newEntity());

    assert.ok(next);
    assert.equal(adapter.complete(next), true);
    assert.equal(queue.status(id), 'completed');
    world.dispose();
});

test('ignores a foreign world and gives clones independent assignment lifetimes', () => {
    const world = createWorld();
    const foreign = createWorld();
    const queue = new Jobs();
    const adapter = createJobsEcs(world, queue, { workerId });
    const id = queue.enqueue('repair');
    const worker = world.newEntity();

    assert.equal(adapter.claim(id, foreign.newEntity()), null);
    const token = adapter.claim(id, worker);

    assert.ok(token);
    const clone = worker.clone();
    const second = queue.enqueue('maintenance');
    const cloneToken = adapter.claim(second, clone);

    assert.ok(cloneToken);
    clone.destroy();
    assert.equal(queue.status(second), 'queued');
    assert.equal(queue.isCurrent(token), true);
    assert.equal(adapter.complete(token), true);
    foreign.dispose();
    world.dispose();
});

test('can reissue after external queue cancellation without losing the new claim', () => {
    const world = createWorld();
    const queue = new Jobs();
    const adapter = createJobsEcs(world, queue, { workerId });
    const worker = world.newEntity();
    const job = queue.enqueue('pick');
    const previous = adapter.claim(job, worker);

    assert.ok(previous);
    assert.equal(queue.cancel(previous, true), true);
    const current = adapter.claim(job, worker);

    assert.ok(current);
    assert.equal(adapter.complete(previous), false);
    worker.destroy();
    assert.equal(queue.status(job), 'queued');
    assert.equal(adapter.complete(current), false);
    world.dispose();
});

test('two adapters in one world release independent jobs on world disposal', () => {
    const world = createWorld();
    const first = new Jobs();
    const second = new Jobs();
    const a = createJobsEcs(world, first, { workerId });
    const b = createJobsEcs(world, second, { workerId, requeueOnRemove: false });

    world.initialize();
    const entity = world.newEntity();
    const left = first.enqueue('repair');
    const right = second.enqueue('pick');
    const leftToken = a.claim(left, entity);
    const rightToken = b.claim(right, entity);

    assert.ok(leftToken);
    assert.ok(rightToken);
    assert.equal(a.complete(rightToken), false);
    world.dispose();
    assert.equal(first.status(left), 'queued');
    assert.equal(second.status(right), 'cancelled');
    assert.equal(a.complete(leftToken), false);
    assert.equal(b.complete(rightToken), false);
    a.dispose();
    b.dispose();
});

test('explicit adapter disposal is idempotent and keeps unrelated queue work', () => {
    const world = createWorld();
    const queue = new Jobs();
    const adapter = createJobsEcs(world, queue, { workerId });
    const entity = world.newEntity();
    const tracked = queue.enqueue('tracked');
    const direct = queue.enqueue('direct');

    assert.ok(adapter.claim(tracked, entity));
    const other = queue.claim(direct, entity.id + 1);

    assert.ok(other);
    adapter.dispose();
    adapter.dispose();
    assert.equal(queue.status(tracked), 'queued');
    assert.equal(adapter.claim(tracked, entity), null);
    assert.equal(queue.isCurrent(other), true);
    world.dispose();
});

test('a rejected ECS mutation leaves the queue ready to retry', () => {
    const world = createWorld();
    const queue = new Jobs();
    const adapter = createJobsEcs(world, queue, { workerId });

    world.initialize();
    const worker = world.newEntity();
    const job = queue.enqueue('retry');

    world.query()
        .forEachStable(() => {
            assert.throws(() => {
                return adapter.claim(job, worker);
            }, /stable query/);
        });
    assert.equal(queue.status(job), 'queued');

    const token = adapter.claim(job, worker);

    assert.ok(token);
    world.query()
        .forEachStable(() => {
            assert.throws(() => {
                return adapter.complete(token);
            }, /stable query/);
        });
    assert.equal(queue.isCurrent(token), true);
    assert.equal(adapter.complete(token), true);
    world.dispose();
});
