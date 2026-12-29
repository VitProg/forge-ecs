import { Session } from 'node:inspector';
import { runWorkload } from './workload.mjs';

/** Sampling measures accumulated allocations, including garbage collected by GC. It is not retained heap. */
const session = new Session();

session.connect();

const post = (method, params = {}) => {
    return new Promise((resolve, reject) => {
        session.post(method, params, (error, value) => {
            return error ? reject(error) : resolve(value);
        });
    });
};

try {
    await post('HeapProfiler.startSampling', {
        samplingInterval: 32768,
        includeObjectsCollectedByMajorGC: true,
        includeObjectsCollectedByMinorGC: true,
    });

    const benchmark = runWorkload();
    const { profile } = await post('HeapProfiler.stopSampling');
    const frames = new Map();
    let estimatedAllocatedBytes = 0;
    const visit = (node) => {
        estimatedAllocatedBytes += node.selfSize;

        const frame = node.callFrame;
        const key = `${frame.functionName || '(anonymous)'} @ ${frame.url}:${frame.lineNumber + 1}`;

        frames.set(key, (frames.get(key) ?? 0) + node.selfSize);

        for (const child of node.children) {
            visit(child);
        }
    };

    visit(profile.head);
    console.log(
        JSON.stringify(
            {
                measuredAt: new Date()
                    .toISOString(),
                sourceVersion: benchmark.libraryVersion,
                framework: benchmark.framework,
                runtime: {
                    node: process.version,
                    v8: process.versions.v8,
                    platform: process.platform,
                },
                configuration: benchmark.configuration,
                correctness: benchmark.correctness,
                methodology:
                    'V8 sampling estimate across the entire workload including setup, warm-up, checks and teardown; includes objects collected by minor and major GC. Not exact allocated bytes. Profiled timings are intentionally omitted.',
                samplingIntervalBytes: 32768,
                estimatedAllocatedBytes,
                sampleCount: profile.samples.length,
                largestAllocatingFrames: [...frames]
                    .filter(([, bytes]) => {
                        return bytes > 0;
                    })
                    .sort((a, b) => {
                        return b[1] - a[1];
                    })
                    .slice(0, 20)
                    .map(([frame, estimatedBytes]) => {
                        return { frame, estimatedBytes };
                    }),
            },
            null,
            2,
        ),
    );
} finally {
    session.disconnect();
}
