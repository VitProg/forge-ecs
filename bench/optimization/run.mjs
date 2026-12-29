import { writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { runOptimizationSuite } from '../../dist/bench/optimization/scenarios.js';

/** The CLI runs exactly one mode; different modes and runtimes are measured sequentially. */
const options = { mode: 'entity' };
let output;
const names = {
    '--entities': 'entityCount',
    '--warmup': 'warmup',
    '--iterations': 'iterations',
    '--samples': 'samples',
    '--creation-warmup': 'creationWarmup',
};

for (let i = 2; i < process.argv.length; i += 2) {
    const key = process.argv[i];
    const value = process.argv[i + 1];

    if (key === '--output' && value) {
        output = value;
    } else if (key === '--mode' && value) {
        options.mode = value;
    } else if (names[key] && value !== undefined) {
        options[names[key]] = Number(value);
    } else {
        throw new Error(`Unknown/missing argument: ${key}`);
    }
}

const gcAvailable = typeof globalThis.gc === 'function';
const suite = runOptimizationSuite({
    ...options,
    collect: gcAvailable
        ? () => {
              return globalThis.gc();
          }
        : () => {
              // Дополнительных действий не требуется.
          },
    onCase: (row) => {
        return console.error(
            `${row.mode} ${row.scenario} padding=${row.entityPadding}: ${row.medianMs.toFixed(3)} ms/pass`,
        );
    },
});
const document = {
    ...suite,
    measuredAt: new Date()
        .toISOString(),
    runtime: {
        node: process.version,
        v8: process.versions.v8,
        platform: process.platform,
        architecture: process.arch,
        cpu: cpus()[0]?.model,
        logicalCpus: cpus().length,
    },
    memory: {
        gcBetweenSamples: gcAvailable,
        methodology: 'JS exact allocation counter unavailable; null does not mean zero.',
    },
};
const json = JSON.stringify(document, null, 2) + '\n';

if (output) {
    await writeFile(output, json);
    console.error(`Saved ${output}`);
} else {
    console.log(json);
}
