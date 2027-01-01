import assert from 'node:assert/strict';
import test from 'node:test';
import { JOB_HISTORY_LIMIT, Jobs } from '@forge-ecs/jobs';

test('claims each job and each worker exclusively', () => {
    const jobs = new Jobs();
    const first = jobs.enqueue({ kind: 'repair' });
    const second = jobs.enqueue({ kind: 'inspect' });
    const token = jobs.claim(first, 'drone-a');

    assert.ok(token);
    assert.equal(jobs.claim(first, 'drone-b'), null);
    assert.equal(jobs.claim(second, 'drone-a'), null);
    assert.equal(jobs.claim(first + second, 'drone-b'), null);
    assert.equal(jobs.discard(first), false);
    assert.equal(jobs.complete(token), true);
    assert.equal(jobs.complete(token), false);
    assert.equal(jobs.snapshot()[0].workerId, 'drone-a');
    assert.ok(jobs.claim(second, 'drone-a'));
});

test('cancel and reissue invalidate old, copied and foreign tokens', () => {
    const jobs = new Jobs();
    const otherQueue = new Jobs();
    const id = jobs.enqueue('pick');
    const otherToken = otherQueue.claim(otherQueue.enqueue('pick'), 7);
    const first = jobs.claim(id, 7);

    assert.deepEqual(first, otherToken);
    assert.equal(jobs.isCurrent(otherToken), false);
    assert.equal(jobs.complete(otherToken), false);
    assert.equal(jobs.complete({ ...first }), false);
    assert.ok(Object.isFrozen(first));
    assert.equal(jobs.cancel(first, true), true);
    assert.deepEqual(jobs.snapshot()[0], {
        id,
        data: 'pick',
        status: 'queued',
        workerId: null,
    });
    const second = jobs.claim(id, 7);

    assert.notEqual(first.assignment, second.assignment);
    assert.equal(jobs.complete(first), false);
    assert.equal(jobs.cancel(first), false);
    assert.equal(jobs.isCurrent(second), true);
    assert.equal(jobs.cancel(second), true);
    assert.equal(jobs.status(id), 'cancelled');
});

test('bounds closed history without evicting open orders', () => {
    const jobs = new Jobs({ historyLimit: 2 });
    const queued = jobs.enqueue('queued');
    const claimed = jobs.enqueue('claimed');

    jobs.claim(claimed, 1);
    const discarded = jobs.enqueue('discarded');

    assert.equal(jobs.discard(discarded), true);
    assert.equal(jobs.discard(discarded), false);
    const last = [1, 2].map((value) => {
        const job = jobs.enqueue(value);

        assert.ok(jobs.complete(jobs.claim(job, 2)));

        return job;
    });

    assert.equal(jobs.status(discarded), undefined);
    assert.deepEqual(
        jobs.snapshot()
            .map(({ id }) => {
                return id;
            }),
        [queued, claimed, ...last],
    );

    const noHistory = new Jobs({ historyLimit: 0 });

    assert.ok(noHistory.discard(noHistory.enqueue('expired')));
    assert.deepEqual(noHistory.snapshot(), []);
    assert.equal(JOB_HISTORY_LIMIT, 64);
    assert.throws(() => {
        return new Jobs({ historyLimit: -1 });
    }, RangeError);
});
