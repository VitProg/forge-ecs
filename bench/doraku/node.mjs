import { writeFile } from 'node:fs/promises';
import { cpus, totalmem } from 'node:os';
import { runDorakuSuite } from '../../dist/bench/doraku/scenarios.js';

const options = {};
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
    } else if (names[key] && value !== undefined) {
        options[names[key]] = Number(value);
    } else {
        throw new Error(`Unknown/missing argument: ${key}`);
    }
}

const gcAvailable = typeof globalThis.gc === 'function';
const heapBeforeBytes = process.memoryUsage().heapUsed;
const suite = runDorakuSuite({
    ...options,
    collect: gcAvailable
        ? () => {
              return globalThis.gc();
          }
        : () => {
              // Дополнительных действий не требуется.
          },
    onCase: (value) => {
        return console.error(
            `${value.scenario} padding=${value.entityPadding}: ${value.medianMs.toFixed(3)} ms/pass`,
        );
    },
});
const result = {
    ...suite,
    measuredAt: new Date()
        .toISOString(),
    sourceVersion: suite.libraryVersion,
    runtime: {
        node: process.version,
        v8: process.versions.v8,
        platform: process.platform,
        architecture: process.arch,
        cpu: cpus()[0]?.model,
        logicalCpus: cpus().length,
        totalMemoryBytes: totalmem(),
    },
    memory: {
        gcBetweenSamples: gcAvailable,
        heapBeforeBytes,
        heapAfterBytes: process.memoryUsage().heapUsed,
        methodology:
            'Retained heap observation only. allocatedBytes is null: V8 does not expose a counter equivalent to .NET managed allocations.',
    },
};
const json = JSON.stringify(result, null, 2) + '\n';

if (output) {
    await writeFile(output, json);
    console.error(`Saved ${output}`);
} else {
    console.log(json);
}
