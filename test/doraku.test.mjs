import test from 'node:test';
import assert from 'node:assert/strict';
import { runDorakuSuite } from '../dist/bench/doraku/scenarios.js';

test('adapted Doraku suite covers seven scenarios / ten variants with verified padding and four compositions', () => {
    const result = runDorakuSuite({
        entityCount: 11,
        samples: 2,
        warmup: 1,
        iterations: 2,
        creationWarmup: 1,
    });

    assert.equal(result.results.length, 10);
    assert.equal(
        new Set(
            result.results.map((r) => {
                return r.scenario;
            }),
        ).size,
        7,
    );

    for (const row of result.results) {
        assert.equal(row.entityCount, 11);
        assert.equal(row.totalEntities, 11 * (row.entityPadding + 1));
        assert.equal(row.samples.length, 2);
        assert.equal(row.samples[0].checksum, row.samples[1].checksum);
        assert.equal(row.samples[0].allocatedBytes, null);
        assert(row.meanMs >= 0);
        assert(row.medianMs >= 0);
        assert(row.stdDevMs >= 0);

        for (const sample of row.samples) {
            assert.equal(
                sample.elapsedMs,
                sample.totalElapsedMs / row.iterationsPerSample,
            );
        }
    }
});

test('adapted suite rejects invalid benchmark parameters before setup', () => {
    for (const options of [
        { entityCount: 0 },
        { entityCount: 1.5 },
        { samples: 0 },
        { iterations: -1 },
        { warmup: -1 },
        { creationWarmup: NaN },
    ]) {
        assert.throws(() => {
            return runDorakuSuite(options);
        }, RangeError);
    }
});
