import { runWorkload } from './workload.mjs';

/** CLI: node [--expose-gc] bench/node.mjs [entities] [iterations] [warmup]. */
const options = {};

for (const [index, key] of ['entities', 'iterations', 'warmup'].entries()) {
    const argument = process.argv[index + 2];

    if (argument !== undefined) {
        options[key] = Number(argument);
    }
}

const gcAvailable = typeof globalThis.gc === 'function';

if (gcAvailable) {
    globalThis.gc();
}

const heapBefore = process.memoryUsage().heapUsed;
const benchmark = runWorkload(options);

if (gcAvailable) {
    globalThis.gc();
}

const heapAfter = process.memoryUsage().heapUsed;

console.log(
    JSON.stringify(
        {
            measuredAt: new Date()
                .toISOString(),
            sourceVersion: benchmark.libraryVersion,
            runtime: {
                node: process.version,
                v8: process.versions.v8,
                platform: process.platform,
                architecture: process.arch,
            },
            memory: {
                kind: 'retained heap difference, not allocated bytes or allocation count',
                gcBeforeAndAfter: gcAvailable,
                heapUsedBeforeBytes: heapBefore,
                heapUsedAfterBytes: heapAfter,
                retainedHeapDifferenceBytes: heapAfter - heapBefore,
            },
            ...benchmark,
        },
        null,
        2,
    ),
);
