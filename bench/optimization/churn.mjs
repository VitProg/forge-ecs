import { readFile, writeFile } from 'node:fs/promises';

const packageMetadata = JSON.parse(
    await readFile(new URL('../../package.json', import.meta.url), 'utf8'),
);

import { all, none, component, tag, createWorld } from '../../dist/src/index.js';
import { numericComponent, I32 } from '../../dist/src/numeric.js';

/** Вспомогательный workload: tag membership меняется перед каждым Query-pass. */
const options = { entities: 10000, mutate: 100, frames: 100, warmup: 10, samples: 5 };
let output;

for (let i = 2; i < process.argv.length; i += 2) {
    const key = process.argv[i]?.replace(/^--/, '');
    const value = process.argv[i + 1];

    if (key === 'output' && value) {
        output = value;
    } else if (Object.hasOwn(options, key) && value !== undefined) {
        options[key] = Number(value);
    } else {
        throw new Error(
            'Expected --entities/--mutate/--frames/--warmup/--samples/--output value',
        );
    }
}

for (const [key, value] of Object.entries(options)) {
    if (!Number.isSafeInteger(value) || value < (key === 'warmup' ? 0 : 1)) {
        throw new RangeError(`Invalid ${key}`);
    }
}

if (options.mutate > options.entities) {
    throw new RangeError('mutate must not exceed entities');
}

const c1 = component(() => {
    return { value: 0 };
});
const c2 = component(() => {
    return { value: 0 };
});
const n1 = numericComponent({ value: I32 });
const n2 = numericComponent({ value: I32 });
const dead = tag();
const results = [];
const collect = () => {
    return globalThis.gc?.();
};

for (const mode of ['entity', 'components', 'stable', 'columns']) {
    const samples = [];

    for (let sample = 0; sample < options.samples; sample++) {
        collect();

        const activeC1 = mode === 'columns' ? n1 : c1;
        const activeC2 = mode === 'columns' ? n2 : c2;
        const world = createWorld();

        world.types.component(activeC1)
            .component(activeC2)
            .tag(dead);
        world.initialize();

        const entities = [];

        for (let i = 0; i < options.entities; i++) {
            const entity = world.newEntity();

            if (mode === 'columns') {
                entity.ensure(activeC1);
            } else {
                entity.add(activeC1);
            }

            entity.set(activeC2, { value: 1 });
            entities.push(entity);
        }

        const query = world.query(all(activeC1, activeC2), none(dead));
        const objectUpdate = (a, b) => {
            a.value += b.value;
        };
        const entityUpdate = (entity) => {
            entity.ref(activeC1).value += entity.read(activeC2).value;
        };
        const columnUpdate = (ids, a, b) => {
            const av = a.value;
            const bv = b.value;

            for (let i = 0; i < ids.length; i++) {
                const id = ids[i];

                av[id] += bv[id];
            }
        };
        const step =
            mode === 'entity'
                ? () => {
                      return query.forEach(entityUpdate);
                  }
                : mode === 'components'
                  ? () => {
                        return query.forEachComponents(objectUpdate);
                    }
                  : mode === 'stable'
                    ? () => {
                          return query.forEachStableComponents(objectUpdate);
                      }
                    : () => {
                          return query.forEachColumns(columnUpdate);
                      };
        let frame = 0;
        const runFrame = () => {
            // Все структурные изменения до Query: stable/columns не обходят свой guard.
            if (frame % 2 === 0) {
                for (let i = 0; i < options.mutate; i++) {
                    entities[i].setTag(dead);
                }
            } else {
                for (let i = 0; i < options.mutate; i++) {
                    entities[i].delete(dead);
                }
            }

            step();
            frame++;
        };

        try {
            for (let i = 0; i < options.warmup; i++) {
                runFrame();
            }

            const started = performance.now();

            for (let i = 0; i < options.frames; i++) {
                runFrame();
            }

            const totalElapsedMs = performance.now() - started;
            const totalFrames = options.warmup + options.frames;
            const changedValue = Math.floor(totalFrames / 2);
            const expectedMatching =
                options.entities - (totalFrames % 2 ? options.mutate : 0);
            let checksum = 0;

            for (let i = 0; i < entities.length; i++) {
                const entity = entities[i];
                const expected = i < options.mutate ? changedValue : totalFrames;

                if (
                    entity.read(activeC1).value !== expected ||
                    entity.read(activeC2).value !== 1
                ) {
                    throw new Error(`${mode}: wrong value after membership churn`);
                }

                if (entity.has(dead) !== (i < options.mutate && totalFrames % 2 === 1)) {
                    throw new Error(`${mode}: tag state mismatch`);
                }

                checksum += entity.read(activeC1).value + 1;
            }

            let matching = 0;
            const seen = new Set();

            query.forEach((entity) => {
                if (seen.has(entity.id)) {
                    throw new Error('Duplicate churn Query entity');
                }

                seen.add(entity.id);
                matching++;
            });

            if (matching !== expectedMatching || world.entityCount !== options.entities) {
                throw new Error(`${mode}: wrong matching/total entity count`);
            }

            samples.push({
                elapsedMs: totalElapsedMs / options.frames,
                totalElapsedMs,
                checksum,
                matching,
                structuralChanges: options.mutate * options.frames,
            });
        } finally {
            world.dispose();
        }

        collect();
    }

    const times = samples
        .map((sample) => {
            return sample.elapsedMs;
        })
        .sort((a, b) => {
            return a - b;
        });
    const meanMs =
        times.reduce((a, b) => {
            return a + b;
        }, 0) / times.length;
    const medianMs =
        times.length % 2
            ? times[times.length >>> 1]
            : (times[times.length / 2 - 1] + times[times.length / 2]) / 2;
    const stdDevMs =
        times.length > 1
            ? Math.sqrt(
                  times.reduce((sum, value) => {
                      return sum + (value - meanMs) ** 2;
                  }, 0) /
                      (times.length - 1),
              )
            : 0;

    results.push({ mode, meanMs, medianMs, stdDevMs, samples });
    console.error(`Churn ${mode}: ${medianMs.toFixed(3)} ms/frame (mutation + Query)`);
}

for (const row of results) {
    if (
        row.samples.some((sample) => {
            return sample.checksum !== results[0].samples[0].checksum;
        })
    ) {
        throw new Error('Churn checksums differ by mode/sample');
    }
}

const document = {
    schemaVersion: 1,
    libraryVersion: packageMetadata.version,
    measuredAt: new Date()
        .toISOString(),
    runtime: { node: process.version, v8: process.versions.v8 },
    configuration: options,
    methodology:
        'Auxiliary workload, not Doraku or old-core baseline. Each measured frame toggles tags on a fixed subset before a complete Query pass. Timed region includes mutation and cache rebuild/query. Setup, validation, teardown and GC between fixtures excluded. Five independent fixtures by default; elapsedMs is per-frame average; matching alternates N-mutate and N.',
    gcBetweenSamples: typeof globalThis.gc === 'function',
    results,
};
const json = JSON.stringify(document, null, 2) + '\n';

if (output) {
    await writeFile(output, json);
    console.error(`Saved ${output}`);
} else {
    console.log(json);
}
