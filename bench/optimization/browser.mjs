import { runOptimizationSuite } from '../../dist/bench/optimization/scenarios.js';

try {
    const parameters = new URLSearchParams(location.search);
    const options = { mode: parameters.get('mode') ?? 'entity' };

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
    const suite = runOptimizationSuite({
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
        runtime: {
            userAgent: navigator.userAgent,
            hardwareConcurrency: navigator.hardwareConcurrency,
        },
        memory: {
            gcBetweenSamples: gcAvailable,
            methodology: 'JS exact allocation counters unavailable; null is not zero.',
        },
    };

    globalThis.ecsOptimizationResult = result;
    document.querySelector('#result').textContent = JSON.stringify(result, null, 2);
} catch (error) {
    globalThis.ecsOptimizationError = String(error?.stack ?? error);
    document.querySelector('#result').textContent = globalThis.ecsOptimizationError;
}
