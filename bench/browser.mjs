import { runWorkload } from './workload.mjs';

// Synchronous module startup before load also works in headless --dump-dom without a virtual clock.
{
    const output = document.querySelector('#result');

    try {
        const parameters = new URLSearchParams(location.search);
        const options = {};

        for (const key of ['entities', 'iterations', 'warmup']) {
            if (parameters.has(key)) {
                options[key] = Number(parameters.get(key));
            }
        }

        const heapBefore = performance.memory?.usedJSHeapSize ?? null;
        const benchmark = runWorkload(options);
        const heapAfter = performance.memory?.usedJSHeapSize ?? null;
        const result = {
            measuredAt: new Date()
                .toISOString(),
            sourceVersion: benchmark.libraryVersion,
            runtime: { userAgent: navigator.userAgent },
            memory: {
                kind: 'nonstandard performance.memory observation; not allocations; GC is uncontrolled',
                heapUsedBeforeBytes: heapBefore,
                heapUsedAfterBytes: heapAfter,
                observedHeapDifferenceBytes:
                    heapBefore === null || heapAfter === null
                        ? null
                        : heapAfter - heapBefore,
            },
            ...benchmark,
        };

        globalThis.ecsBenchmarkResult = result;
        output.textContent = JSON.stringify(result, null, 2);
    } catch (error) {
        globalThis.ecsBenchmarkError = String(error?.stack ?? error);
        output.textContent = globalThis.ecsBenchmarkError;
    }
}
