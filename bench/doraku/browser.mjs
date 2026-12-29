import { runDorakuSuite } from '../../dist/bench/doraku/scenarios.js';

try {
    const parameters = new URLSearchParams(location.search);
    const options = {};

    for (const key of [
        'entityCount',
        'warmup',
        'iterations',
        'samples',
        'creationWarmup',
    ]) {
        if (parameters.has(key)) {
            options[key] = Number(parameters.get(key));
        }
    }

    const gcAvailable = typeof globalThis.gc === 'function';
    const suite = runDorakuSuite({
        ...options,
        collect: gcAvailable
            ? () => {
                  return globalThis.gc();
              }
            : () => {
                  // Дополнительных действий не требуется.
              },
    });
    const result = {
        ...suite,
        measuredAt: new Date()
            .toISOString(),
        sourceVersion: suite.libraryVersion,
        runtime: {
            userAgent: navigator.userAgent,
            hardwareConcurrency: navigator.hardwareConcurrency,
        },
        memory: {
            gcBetweenSamples: gcAvailable,
            methodology:
                'JS allocation counters unavailable; null does not mean zero allocated bytes.',
        },
    };

    globalThis.ecsDorakuResult = result;
    document.querySelector('#result').textContent = JSON.stringify(result, null, 2);
} catch (error) {
    globalThis.ecsDorakuError = String(error?.stack ?? error);
    document.querySelector('#result').textContent = globalThis.ecsDorakuError;
}
