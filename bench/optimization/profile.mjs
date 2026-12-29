import { Session } from 'node:inspector';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { all, component, createWorld } from '../../dist/src/index.js';

/** Measures CPU only in the warmed system loop; setup, verification, and disposal are outside the profile. */
const packageMetadata = JSON.parse(
    await readFile(new URL('../../package.json', import.meta.url), 'utf8'),
);
const options = {
    mode: 'entity',
    entities: 100000,
    warmup: 20,
    iterations: 200,
    output: '.profiles/Query-baseline.cpuprofile',
};

for (let i = 2; i < process.argv.length; i += 2) {
    const key = process.argv[i]?.replace(/^--/, '');
    const value = process.argv[i + 1];

    if (!(key in options) || value === undefined) {
        throw new Error(
            'Expected --mode/--entities/--warmup/--iterations/--output value',
        );
    }

    options[key] = typeof options[key] === 'number' ? Number(value) : value;
}

if (!['entity', 'components', 'stable', 'columns'].includes(options.mode)) {
    throw new Error('Unknown mode');
}

for (const key of ['entities', 'warmup', 'iterations']) {
    if (
        !Number.isSafeInteger(options[key]) ||
        options[key] < (key === 'warmup' ? 0 : 1)
    ) {
        throw new Error(`Invalid ${key}`);
    }
}

const numeric =
    options.mode === 'columns' ? await import('../../dist/src/numeric.js') : undefined;
const make = () => {
    return numeric
        ? numeric.numericComponent({ value: numeric.I32 })
        : component(() => {
              return { value: 0 };
          });
};
const c1 = make();
const c2 = make();
const c3 = make();
const world = createWorld();

world.types.component(c1)
    .component(c2)
    .component(c3);
world.initialize();

for (let i = 0; i < options.entities; i++) {
    world.newEntity()
        .set(c1, { value: 0 })
        .set(c2, { value: 1 })
        .set(c3, { value: 1 });
}

const query = world.query(all(c1, c2, c3));
const entity = (e) => {
    e.ref(c1).value += e.read(c2).value + e.read(c3).value;
};
const components = (a, b, c) => {
    a.value += b.value + c.value;
};
const columns = (ids, a, b, c) => {
    const av = a.value;
    const bv = b.value;
    const cv = c.value;

    for (let i = 0; i < ids.length; i++) {
        const id = ids[i];

        av[id] += bv[id] + cv[id];
    }
};
const step =
    options.mode === 'entity'
        ? () => {
              return query.forEach(entity);
          }
        : options.mode === 'components'
          ? () => {
                return query.forEachComponents(components);
            }
          : options.mode === 'stable'
            ? () => {
                  return query.forEachStableComponents(components);
              }
            : () => {
                  return query.forEachColumns(columns);
              };
const session = new Session();

session.connect();

const post = (method, params = {}) => {
    return new Promise((resolve, reject) => {
        return session.post(method, params, (error, value) => {
            return error ? reject(error) : resolve(value);
        });
    });
};

try {
    for (let i = 0; i < options.warmup; i++) {
        step();
    }

    globalThis.gc?.();
    await post('Profiler.enable');
    await post('Profiler.setSamplingInterval', { interval: 1000 });
    await post('Profiler.start');

    const start = performance.now();

    for (let i = 0; i < options.iterations; i++) {
        step();
    }

    const elapsedMs = performance.now() - start;
    const { profile } = await post('Profiler.stop');
    let checksum = 0;
    let count = 0;

    query.forEach((e) => {
        const value = e.read(c1).value;

        if (value !== (options.warmup + options.iterations) * 2) {
            throw new Error('Profile checksum mismatch');
        }

        checksum += value + 1;
        count++;
    });

    if (count !== options.entities) {
        throw new Error('Profile entity count mismatch');
    }

    const nodes = new Map(
        profile.nodes.map((node) => {
            return [node.id, node];
        }),
    );
    const exclusive = new Map();
    let sampledMicros = 0;

    for (let i = 0; i < profile.samples.length; i++) {
        const node = nodes.get(profile.samples[i]);
        const micros = profile.timeDeltas[i] ?? 0;

        sampledMicros += micros;

        const frame = node.callFrame;
        const key = `${frame.functionName || '(anonymous)'} @ ${frame.url}:${frame.lineNumber + 1}`;
        const entry = exclusive.get(key) ?? {
            function: frame.functionName || '(anonymous)',
            url: frame.url,
            line: frame.lineNumber + 1,
            hits: 0,
            sampledMicros: 0,
        };

        entry.hits++;
        entry.sampledMicros += micros;
        exclusive.set(key, entry);
    }

    const summary = {
        schemaVersion: 1,
        framework: 'ForgeECS',
        libraryVersion: packageMetadata.version,
        measuredAt: new Date()
            .toISOString(),
        runtime: { node: process.version, v8: process.versions.v8 },
        configuration: options,
        methodology:
            'Inspector CPU sampling of warmed timed loop only. Exclusive sampled microseconds and hit percentages, not allocations or a wall-time attribution guarantee; profiled elapsed is not used as benchmark speed.',
        elapsedMs,
        checksum,
        entityCount: count,
        sampleCount: profile.samples.length,
        sampledMicros,
        exclusive: [...exclusive.values()]
            .sort((a, b) => {
                return b.sampledMicros - a.sampledMicros;
            })
            .slice(0, 25)
            .map((row) => {
                return {
                    ...row,
                    percent: sampledMicros
                        ? (row.sampledMicros / sampledMicros) * 100
                        : 0,
                };
            }),
    };
    const output = resolve(options.output);

    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, JSON.stringify(profile));
    await writeFile(
        output.replace(/\.cpuprofile$/, '') + '.summary.json',
        JSON.stringify(summary, null, 2) + '\n',
    );
    console.log(
        JSON.stringify(
            {
                output,
                elapsedMs,
                sampleCount: summary.sampleCount,
                top: summary.exclusive.slice(0, 10),
            },
            null,
            2,
        ),
    );
} finally {
    session.disconnect();
    world.dispose();
}
