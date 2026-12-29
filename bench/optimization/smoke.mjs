import assert from 'node:assert/strict';
import {
    executionModes,
    runOptimizationSuite,
} from '../../dist/bench/optimization/scenarios.js';

/** Малый прогон проверяет workloads; это не timing evidence. */
for (const mode of executionModes) {
    const suite = runOptimizationSuite({
        mode,
        entityCount: 11,
        samples: 2,
        warmup: 1,
        iterations: 2,
        creationWarmup: 1,
    });

    assert.equal(suite.results.length, 10);
    assert.equal(
        new Set(
            suite.results.map((row) => {
                return row.scenario;
            }),
        ).size,
        7,
    );

    for (const row of suite.results) {
        assert.equal(row.mode, mode);
        assert.equal(row.samples.length, 2);
        assert.equal(row.samples[0].checksum, row.samples[1].checksum);
        assert.equal(row.totalEntities, 11 * (row.entityPadding + 1));
    }

    console.log(`Optimization smoke ${mode}: 10/10 cases OK`);
}
