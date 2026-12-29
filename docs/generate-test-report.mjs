import { copyFile, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { relative } from 'node:path';
import { run } from 'node:test';
import prettier from 'prettier';

/** Собирает единый отчёт из проверенных функциональных и benchmark-результатов. */
const root = fileURLToPath(new URL('../', import.meta.url));
const load = async (path) => {
    return JSON.parse(
        await readFile(new URL(path, new URL('../', import.meta.url)), 'utf8'),
    );
};
const packageMetadata = await load('package.json');
const isForgeFramework = (framework) => {
    // Historical benchmark JSON keeps the name recorded when its measurements were taken.
    return framework === 'ForgeECS' || framework === 'TypeECS';
};
const functionalPath = new URL(
    '../bench/optimization/results-functional-tests.json',
    import.meta.url,
);

if (process.argv.includes('--run-tests')) {
    const files = (await readdir(new URL('../test/', import.meta.url)))
        .filter((name) => {
            return name.endsWith('.test.mjs') && name !== 'doraku.test.mjs';
        })
        .sort()
        .map((name) => {
            return fileURLToPath(new URL(`../test/${name}`, import.meta.url));
        });
    const stream = run({ files, concurrency: 1 });
    const tests = [];

    for await (const event of stream) {
        if (event.type === 'test:pass' || event.type === 'test:fail') {
            tests.push({
                name: event.data.name,
                file: relative(root, event.data.file ?? '')
                    .replaceAll('\\', '/'),
                passed: event.type === 'test:pass',
                durationMs: event.data.details?.duration_ms ?? null,
            });
        }
    }

    const result = {
        measuredAt: new Date()
            .toISOString(),
        node: process.version,
        libraryVersion: packageMetadata.version,
        total: tests.length,
        passed: tests.filter((test) => {
            return test.passed;
        }).length,
        failed: tests.filter((test) => {
            return !test.passed;
        }).length,
        tests,
    };

    await writeFile(functionalPath, JSON.stringify(result, null, 2) + '\n');

    if (result.failed || result.total === 0) {
        throw Error(`Functional tests: ${result.passed}/${result.total}`);
    }
}

const functional = await load('bench/optimization/results-functional-tests.json');

if (
    functional.libraryVersion !== packageMetadata.version ||
    functional.failed !== 0 ||
    functional.passed !== functional.total ||
    functional.total !== 141
) {
    throw Error('Functional suite is not the expected green 0.4.0 suite');
}

const examplesSourceUrl = new URL(
    '../.profiles/results-documentation-examples.json',
    import.meta.url,
);
const examplesUrl = new URL(
    '../bench/optimization/results-documentation-examples.json',
    import.meta.url,
);

await copyFile(examplesSourceUrl, examplesUrl);
const examples = JSON.parse(await readFile(examplesUrl, 'utf8'));

if (
    examples.libraryVersion !== packageMetadata.version ||
    !examples.strictTypeScript ||
    !examples.runtimeExecuted ||
    !examples.total ||
    examples.total !== examples.passed
) {
    throw Error('Documentation examples are not green/current');
}

const modes = [
    ['entity', 'query.forEach — Entity'],
    ['stable-entity', 'query.forEachStable — Entity'],
    ['components', 'query.forEachComponents'],
    ['stable', 'query.forEachStableComponents'],
    ['numeric-entity', 'numericComponent + query.forEach'],
    ['numeric-stable-entity', 'numericComponent + query.forEachStable'],
    ['numeric-components', 'numericComponent + query.forEachComponents'],
    ['numeric-stable', 'numericComponent + query.forEachStableComponents'],
    ['columns', 'query.forEachColumns'],
    ['entity-components', 'query.forEachEntityComponents'],
    ['stable-entity-components', 'query.forEachStableEntityComponents'],
    ['numeric-entity-components', 'numericComponent + query.forEachEntityComponents'],
    [
        'numeric-stable-entity-components',
        'numericComponent + query.forEachStableEntityComponents',
    ],
    ['iterator', 'for…of query'],
    ['iterator-components', 'for…of query.iterateComponents()'],
    ['numeric-iterator', 'numericComponent + for…of query'],
    [
        'numeric-iterator-components',
        'numericComponent + for…of query.iterateComponents()',
    ],
];
const modesByName = new Map(modes);
const objectCallbackModes = [
    'entity',
    'stable-entity',
    'components',
    'stable',
    'entity-components',
    'stable-entity-components',
];
const numericCallbackModes = [
    'numeric-entity',
    'numeric-stable-entity',
    'numeric-components',
    'numeric-stable',
    'numeric-entity-components',
    'numeric-stable-entity-components',
];
const iteratorModes = [
    'iterator',
    'iterator-components',
    'numeric-iterator',
    'numeric-iterator-components',
];
const suites = new Map();
const expectedConfig = {
    entityCount: 100000,
    warmup: 10,
    iterations: 20,
    samples: 5,
    creationWarmup: 2,
};

function assertConfiguration(configuration, label) {
    for (const [field, expected] of Object.entries(expectedConfig)) {
        if (configuration[field] !== expected) {
            throw Error(`Configuration mismatch ${label}/${field}`);
        }
    }
}

function validateSamples(row, label) {
    if (
        !Array.isArray(row.samples) ||
        row.samples.length !== expectedConfig.samples ||
        !Number.isFinite(row.medianMs) ||
        row.medianMs <= 0
    ) {
        throw Error(`Invalid sample metadata ${label}`);
    }

    const checksum = row.samples[0].checksum;

    if (
        !Number.isFinite(checksum) ||
        row.samples.some((sample) => {
            return (
                sample.checksum !== checksum ||
                !Number.isFinite(sample.elapsedMs) ||
                sample.elapsedMs <= 0
            );
        })
    ) {
        throw Error(`Invalid timing/checksum ${label}`);
    }
}

for (const [mode] of modes) {
    const suite = await load(`bench/optimization/results-node-${mode}.json`);

    if (
        suite.libraryVersion !== packageMetadata.version ||
        suite.mode !== mode ||
        suite.schemaVersion !== 1 ||
        suite.results.length !== 10
    ) {
        throw Error(`Unexpected Node suite ${mode}`);
    }

    assertConfiguration(suite.configuration, `Node/${mode}`);

    if (
        !suite.refreshRunId ||
        !suite.sourceGitCommit ||
        typeof suite.sourceGitDirty !== 'boolean' ||
        !suite.sourceHashSha256
    ) {
        throw Error(`Missing Node provenance ${mode}`);
    }

    for (const row of suite.results) {
        if (!isForgeFramework(row.framework) || row.mode !== mode) {
            throw Error(`Unexpected Node framework/mode ${mode}`);
        }

        validateSamples(row, `Node/${mode}/${row.scenario}/${row.entityPadding}`);
    }

    suites.set(mode, suite);
}

const reference = suites.get('entity');
const key = (row) => {
    return `${row.scenario}:${row.entityPadding}`;
};
const expectedRows = new Map(
    reference.results.map((row) => {
        return [key(row), row];
    }),
);

if (expectedRows.size !== 10) {
    throw Error('Reference suite has duplicate cases');
}

const refreshRunId = reference.refreshRunId;
const sourceGitCommit = reference.sourceGitCommit;
const sourceGitDirty = reference.sourceGitDirty;
const sourceHashSha256 = reference.sourceHashSha256;

for (const [mode, suite] of suites) {
    if (
        suite.refreshRunId !== refreshRunId ||
        suite.sourceGitCommit !== sourceGitCommit ||
        suite.sourceGitDirty !== sourceGitDirty ||
        suite.sourceHashSha256 !== sourceHashSha256
    ) {
        throw Error(`Node provenance mismatch ${mode}`);
    }
}

for (const [mode, suite] of suites) {
    const index = new Map(
        suite.results.map((row) => {
            return [key(row), row];
        }),
    );

    if (index.size !== expectedRows.size) {
        throw Error(`Node case set mismatch ${mode}`);
    }

    for (const [caseKey, expected] of expectedRows) {
        const row = index.get(caseKey);

        if (
            !row ||
            row.entityCount !== expected.entityCount ||
            row.totalEntities !== expected.totalEntities ||
            row.iterationsPerSample !== expected.iterationsPerSample ||
            row.samples[0].checksum !== expected.samples[0].checksum
        ) {
            throw Error(`Node cross-mode mismatch ${mode}/${caseKey}`);
        }
    }
}

const scenarioNames = {
    CreateEntityWithOneComponent: 'Создание / 1 компонент',
    CreateEntityWithTwoComponents: 'Создание / 2 компонента',
    CreateEntityWithThreeComponents: 'Создание / 3 компонента',
    SystemWithOneComponent: 'Система / 1 компонент',
    SystemWithTwoComponents: 'Система / 2 компонента',
    SystemWithThreeComponents: 'Система / 3 компонента',
    SystemWithTwoComponentsMultipleComposition: 'Система / 2 компонента, 4 состава',
};
const fixed = (value) => {
    return value.toFixed(3);
};

const browser = new Map();

for (const [mode] of modes) {
    const suite = await load(`bench/optimization/results-chromium-${mode}.json`);

    if (
        suite.libraryVersion !== packageMetadata.version ||
        suite.mode !== mode ||
        suite.schemaVersion !== 1 ||
        suite.results.length !== 10
    ) {
        throw Error(`Unexpected Chromium suite ${mode}`);
    }

    assertConfiguration(suite.configuration, `Chromium/${mode}`);

    if (
        suite.refreshRunId !== refreshRunId ||
        suite.sourceGitCommit !== sourceGitCommit ||
        suite.sourceGitDirty !== sourceGitDirty ||
        suite.sourceHashSha256 !== sourceHashSha256
    ) {
        throw Error(`Chromium provenance mismatch ${mode}`);
    }

    const index = new Map(
        suite.results.map((row) => {
            return [key(row), row];
        }),
    );

    if (index.size !== expectedRows.size) {
        throw Error(`Chromium case set mismatch ${mode}`);
    }

    for (const [caseKey, expected] of expectedRows) {
        const row = index.get(caseKey);

        validateSamples(row, `Chromium/${mode}/${caseKey}`);

        if (
            !isForgeFramework(row.framework) ||
            row.mode !== mode ||
            row.entityCount !== expected.entityCount ||
            row.totalEntities !== expected.totalEntities ||
            row.iterationsPerSample !== expected.iterationsPerSample ||
            row.samples[0].checksum !== expected.samples[0].checksum
        ) {
            throw Error(`Chromium cross-mode mismatch ${mode}/${caseKey}`);
        }
    }

    browser.set(mode, suite);
}

const csharp = await load('bench/optimization/results-csharp-current.json');
const frameworks = ['StaticECS', 'Arch', 'DefaultEcs'];

if (
    !csharp.generatedAtUtc ||
    !csharp.runtime?.version ||
    !csharp.libraries?.staticECS ||
    !csharp.libraries?.arch ||
    !csharp.libraries?.defaultEcs
) {
    throw Error('C# reference metadata is incomplete');
}

assertConfiguration(csharp.configuration, 'C#');

if (
    csharp.refreshRunId !== refreshRunId ||
    csharp.sourceGitCommit !== sourceGitCommit ||
    csharp.sourceGitDirty !== sourceGitDirty ||
    !csharp.sourceHashSha256
) {
    throw Error('C# provenance does not match the refresh run');
}

const csharpIndexes = new Map();

for (const framework of frameworks) {
    const rows = csharp.results.filter((row) => {
        return row.framework === framework;
    });
    const index = new Map(
        rows.map((row) => {
            return [key(row), row];
        }),
    );

    if (rows.length !== 10 || index.size !== expectedRows.size) {
        throw Error(`C# case set mismatch ${framework}`);
    }

    for (const [caseKey, expected] of expectedRows) {
        const row = index.get(caseKey);

        validateSamples(row, `C#/${framework}/${caseKey}`);

        if (
            row.entityCount !== expected.entityCount ||
            row.totalEntities !== expected.totalEntities ||
            row.iterationsPerSample !== expected.iterationsPerSample ||
            row.samples[0].checksum !== expected.samples[0].checksum
        ) {
            throw Error(`C# cross-mode mismatch ${framework}/${caseKey}`);
        }
    }

    csharpIndexes.set(framework, index);
}

function performanceTable(runtime, selectedModes) {
    const headings = selectedModes.map((mode) => {
        return modesByName.get(mode);
    });

    return [
        `| Сценарий | Padding | ${headings.join(' | ')} |`,
        `|---|---:|${headings
            .map(() => {
                return '---:';
            })
            .join('|')}|`,
        ...reference.results.map((caseRow) => {
            return `| ${scenarioNames[caseRow.scenario]} | ${caseRow.entityPadding} | ${selectedModes
                .map((mode) => {
                    const row = (runtime === 'Node' ? suites : browser).get(mode).results.find((candidate) => {
                            return key(candidate) === key(caseRow);
                        });

                    return fixed(row.medianMs);
                })
                .join(' | ')} |`;
        }),
    ].join('\n');
}

function performanceSections(runtime) {
    return [
        `### Object callbacks\n\n${performanceTable(runtime, objectCallbackModes)}`,
        `### Numeric callbacks\n\n${performanceTable(runtime, numericCallbackModes)}`,
        `### Iterator и columns\n\n${performanceTable(runtime, [...iteratorModes, 'columns'])}`,
    ].join('\n\n');
}

function comparisonTable(runtime, modesToCompare) {
    return [
        `| Сценарий | Padding | C# StaticECS | C# Arch | C# DefaultEcs | ${modesToCompare
            .map((mode) => {
                return `${runtime} ${modesByName.get(mode)}`;
            })
            .join(' | ')} |`,
        `|---|---:|---:|---:|---:|${modesToCompare
            .map(() => {
                return '---:';
            })
            .join('|')}|`,
        ...reference.results.map((caseRow) => {
            const values = frameworks.map((framework) => {
                return (
                    csharpIndexes.get(framework)
                        .get(key(caseRow)).medianMs
                );
            });

            values.push(
                ...modesToCompare.map((mode) => {
                    const suite = (runtime === 'Node' ? suites : browser).get(mode);

                    return suite.results.find((row) => {
                        return key(row) === key(caseRow);
                    }).medianMs;
                }),
            );

            return `| ${scenarioNames[caseRow.scenario]} | ${caseRow.entityPadding} | ${values
                .map(fixed)
                .join(' | ')} |`;
        }),
    ].join('\n');
}

function ratioCounts(mode, framework, runtime = 'Node') {
    const ratios = reference.results
        .filter((row) => {
            return row.scenario.startsWith('System');
        })
        .map((row) => {
            const typeSuites = (runtime === 'Node' ? suites : browser).get(mode);
            const tsMs = typeSuites.results.find((candidate) => {
                return key(candidate) === key(row);
            }).medianMs;
            const csharpMs = csharpIndexes.get(framework)
                .get(key(row)).medianMs;

            return tsMs / csharpMs;
        });

    return {
        faster: ratios.filter((ratio) => {
            return ratio < 1;
        }).length,
        slower: ratios.filter((ratio) => {
            return ratio > 1;
        }).length,
        min: Math.min(...ratios),
        max: Math.max(...ratios),
    };
}

const churn = await load('bench/optimization/results-churn-node.json');
const churnLabels = {
    entity: 'Entity / for',
    components: 'Components / for',
    stable: 'Stable / for',
    columns: 'Columns',
};

if (
    churn.libraryVersion !== packageMetadata.version ||
    churn.refreshRunId !== refreshRunId ||
    churn.sourceGitCommit !== sourceGitCommit ||
    churn.sourceGitDirty !== sourceGitDirty ||
    !churn.sourceHashSha256 ||
    churn.configuration.entities !== 10000 ||
    churn.configuration.mutate !== 100 ||
    churn.configuration.frames !== 100 ||
    churn.configuration.samples !== 5 ||
    churn.results.length !== 4
) {
    throw Error('Unexpected separate structural-churn workload');
}

for (const row of churn.results) {
    if (!churnLabels[row.mode]) {
        throw Error(`Unexpected churn mode ${row.mode}`);
    }

    validateSamples(row, `churn/${row.mode}`);

    if (row.samples[0].checksum !== churn.results[0].samples[0].checksum) {
        throw Error(`Churn checksum mismatch ${row.mode}`);
    }
}

const cpuProfiles = new Map();

for (const mode of ['entity', 'columns']) {
    const profile = await load(`bench/optimization/results-cpu-${mode}.json`);
    const expectedProfile = {
        entity: { entities: 100000, warmup: 20, iterations: 500 },
        columns: { entities: 10000, warmup: 20, iterations: 10000 },
    }[mode];

    if (
        profile.libraryVersion !== packageMetadata.version ||
        !isForgeFramework(profile.framework) ||
        profile.refreshRunId !== refreshRunId ||
        profile.sourceGitCommit !== sourceGitCommit ||
        profile.sourceGitDirty !== sourceGitDirty ||
        !profile.sourceHashSha256 ||
        profile.configuration?.mode !== mode ||
        profile.configuration?.entities !== expectedProfile.entities ||
        profile.configuration?.warmup !== expectedProfile.warmup ||
        profile.configuration?.iterations !== expectedProfile.iterations ||
        !Number.isFinite(profile.elapsedMs) ||
        profile.elapsedMs <= 0 ||
        !Number.isFinite(profile.checksum) ||
        !Number.isFinite(profile.sampleCount) ||
        !Number.isFinite(profile.sampledMicros) ||
        !Array.isArray(profile.exclusive) ||
        profile.exclusive.length === 0
    ) {
        throw Error(`Invalid CPU profile ${mode}`);
    }

    cpuProfiles.set(mode, profile);
}

const broadNode = await load('bench/results-node-win32.json');
const broadBrowser = await load('bench/results-chromium-win32.json');
const allocationSample = await load('bench/results-allocations-node-win32.json');
const broadConfig = {
    entities: 10000,
    iterations: 100,
    warmup: 20,
    samples: 3,
    snapshotEntities: 500,
    snapshotIterations: 10,
    snapshotWarmup: 2,
};

function assertExactObject(actual, expected, label) {
    for (const [field, value] of Object.entries(expected)) {
        if (actual[field] !== value) {
            throw Error(`Configuration mismatch ${label}/${field}`);
        }
    }
}

assertExactObject(broadNode.configuration, broadConfig, 'broad Node');
assertExactObject(broadBrowser.configuration, broadConfig, 'broad Chromium');
assertExactObject(allocationSample.configuration, broadConfig, 'allocation sample');

const broadIndex = (suite, label) => {
    if (
        suite.schemaVersion !== 1 ||
        !suite.correctness?.deterministicChecksums ||
        !Array.isArray(suite.results) ||
        suite.results.length !== 5
    ) {
        throw Error(`Invalid broad workload ${label}`);
    }

    const index = new Map();

    for (const row of suite.results) {
        if (
            !row.name ||
            index.has(row.name) ||
            !Number.isFinite(row.medianElapsedMs) ||
            row.medianElapsedMs <= 0 ||
            row.samples.length !== broadConfig.samples
        ) {
            throw Error(`Invalid broad workload row ${label}/${row.name}`);
        }

        const checksum = row.samples[0].checksum;

        if (
            !Number.isFinite(checksum) ||
            row.samples.some((sample) => {
                return (
                    sample.checksum !== checksum ||
                    !Number.isFinite(sample.elapsedMs) ||
                    sample.elapsedMs <= 0
                );
            })
        ) {
            throw Error(`Bad broad workload checksum/timing ${label}/${row.name}`);
        }

        index.set(row.name, row);
    }

    return index;
};

const broadNodeIndex = broadIndex(broadNode, 'Node');
const broadBrowserIndex = broadIndex(broadBrowser, 'Chromium');

if (
    broadNode.runtime?.platform !== 'win32' ||
    broadNode.libraryVersion !== packageMetadata.version ||
    broadBrowser.libraryVersion !== packageMetadata.version ||
    !isForgeFramework(broadNode.framework) ||
    !isForgeFramework(broadBrowser.framework) ||
    broadNode.refreshRunId !== refreshRunId ||
    broadBrowser.refreshRunId !== refreshRunId ||
    broadNode.sourceGitCommit !== sourceGitCommit ||
    broadBrowser.sourceGitCommit !== sourceGitCommit ||
    broadNode.sourceGitDirty !== sourceGitDirty ||
    broadBrowser.sourceGitDirty !== sourceGitDirty ||
    !broadNode.sourceHashSha256 ||
    !broadBrowser.sourceHashSha256 ||
    broadBrowser.runtime?.userAgent?.includes('HeadlessChrome') !== true ||
    broadNode.memory?.kind !==
        'retained heap difference, not allocated bytes or allocation count' ||
    !Number.isFinite(broadNode.memory.retainedHeapDifferenceBytes) ||
    !Number.isFinite(broadBrowser.memory.observedHeapDifferenceBytes)
) {
    throw Error('Broad workload runtime or memory metadata is incomplete');
}

for (const [name, nodeRow] of broadNodeIndex) {
    const browserRow = broadBrowserIndex.get(name);

    if (!browserRow || browserRow.samples[0].checksum !== nodeRow.samples[0].checksum) {
        throw Error(`Broad Node/Chromium checksum mismatch ${name}`);
    }
}

if (
    allocationSample.sourceVersion !== packageMetadata.version ||
    !isForgeFramework(allocationSample.framework) ||
    allocationSample.refreshRunId !== refreshRunId ||
    allocationSample.sourceGitCommit !== sourceGitCommit ||
    allocationSample.sourceGitDirty !== sourceGitDirty ||
    !allocationSample.sourceHashSha256 ||
    !allocationSample.correctness?.deterministicChecksums ||
    !Number.isFinite(allocationSample.estimatedAllocatedBytes) ||
    !Number.isFinite(allocationSample.samplingIntervalBytes) ||
    !Number.isFinite(allocationSample.sampleCount) ||
    !Array.isArray(allocationSample.largestAllocatingFrames) ||
    allocationSample.largestAllocatingFrames.length === 0 ||
    allocationSample.methodology?.includes('Not exact allocated bytes') !== true
) {
    throw Error('Allocation sampling metadata is incomplete');
}

const dorakuNode = await load('bench/doraku/results-node-win32.json');
const dorakuBrowser = await load('bench/doraku/results-chromium-win32.json');
const dorakuCsharp = await load('bench/doraku/results-csharp-win32.json');

for (const [label, suite] of [
    ['Node', dorakuNode],
    ['Chromium', dorakuBrowser],
    ['C#', dorakuCsharp],
]) {
    assertConfiguration(suite.configuration, `Doraku/${label}`);

    if (suite.results.length !== (label === 'C#' ? 30 : 10)) {
        throw Error(`Unexpected Doraku result count ${label}`);
    }
}

if (
    dorakuNode.libraryVersion !== packageMetadata.version ||
    dorakuBrowser.libraryVersion !== packageMetadata.version ||
    !isForgeFramework(dorakuNode.framework) ||
    !isForgeFramework(dorakuBrowser.framework) ||
    dorakuNode.refreshRunId !== refreshRunId ||
    dorakuBrowser.refreshRunId !== refreshRunId ||
    dorakuCsharp.refreshRunId !== refreshRunId ||
    dorakuNode.sourceGitCommit !== sourceGitCommit ||
    dorakuBrowser.sourceGitCommit !== sourceGitCommit ||
    dorakuCsharp.sourceGitCommit !== sourceGitCommit ||
    dorakuNode.sourceGitDirty !== sourceGitDirty ||
    dorakuBrowser.sourceGitDirty !== sourceGitDirty ||
    dorakuCsharp.sourceGitDirty !== sourceGitDirty ||
    !dorakuNode.sourceHashSha256 ||
    !dorakuBrowser.sourceHashSha256 ||
    !dorakuCsharp.sourceHashSha256 ||
    dorakuNode.upstreamCommit !== dorakuBrowser.upstreamCommit ||
    dorakuNode.upstreamCommit !== dorakuCsharp.upstream.commit ||
    !dorakuNode.measuredAt ||
    !dorakuBrowser.measuredAt ||
    !dorakuCsharp.generatedAtUtc ||
    !dorakuCsharp.runtime?.version ||
    !dorakuCsharp.libraries?.staticECS ||
    !dorakuCsharp.libraries?.arch ||
    !dorakuCsharp.libraries?.defaultEcs
) {
    throw Error('Doraku series metadata is incomplete or inconsistent');
}

const dorakuIndex = new Map();

for (const [label, suite] of [
    ['Node', dorakuNode],
    ['Chromium', dorakuBrowser],
    ['C#', dorakuCsharp],
]) {
    const expectedFrameworks =
        label === 'C#' ? ['StaticECS', 'Arch', 'DefaultEcs'] : ['ForgeECS'];
    const perFramework = new Map();

    for (const framework of expectedFrameworks) {
        const rows = suite.results.filter((row) => {
            return framework === 'ForgeECS'
                ? isForgeFramework(row.framework)
                : row.framework === framework;
        });
        const index = new Map(
            rows.map((row) => {
                return [key(row), row];
            }),
        );

        if (rows.length !== 10 || index.size !== expectedRows.size) {
            throw Error(`Doraku case set mismatch ${label}/${framework}`);
        }

        for (const [caseKey, expected] of expectedRows) {
            const row = index.get(caseKey);

            if (
                !row ||
                row.entityCount !== expected.entityCount ||
                row.totalEntities !== expected.totalEntities ||
                row.iterationsPerSample !== expected.iterationsPerSample
            ) {
                throw Error(
                    `Doraku case metadata mismatch ${label}/${framework}/${caseKey}`,
                );
            }

            validateSamples(row, `Doraku/${label}/${framework}/${caseKey}`);

            if (row.samples[0].checksum !== expected.samples[0].checksum) {
                throw Error(`Doraku checksum mismatch ${label}/${framework}/${caseKey}`);
            }
        }

        perFramework.set(framework, index);
    }

    dorakuIndex.set(label, perFramework);
}

const dorakuComparisonRows = reference.results.map((caseRow) => {
    const frameworkMedians = Object.fromEntries(
        frameworks.map((framework) => {
            return [
                framework,
                dorakuIndex.get('C#')
                    .get(framework)
                    .get(key(caseRow)).medianMs,
            ];
        }),
    );
    const nodeMs = dorakuIndex.get('Node')
        .get('ForgeECS')
        .get(key(caseRow)).medianMs;
    const chromiumMs = dorakuIndex.get('Chromium')
        .get('ForgeECS')
        .get(key(caseRow)).medianMs;

    return {
        scenario: caseRow.scenario,
        entityPadding: caseRow.entityPadding,
        mediansMs: {
            'StaticECS C#': frameworkMedians.StaticECS,
            'Arch C#': frameworkMedians.Arch,
            'DefaultEcs C#': frameworkMedians.DefaultEcs,
            'TS / Node': nodeMs,
            'TS / Chromium': chromiumMs,
        },
        nodeVsStatic: nodeMs / frameworkMedians.StaticECS,
        chromiumVsStatic: chromiumMs / frameworkMedians.StaticECS,
        nodeVsArch: nodeMs / frameworkMedians.Arch,
        chromiumVsArch: chromiumMs / frameworkMedians.Arch,
        nodeVsDefaultEcs: nodeMs / frameworkMedians.DefaultEcs,
        chromiumVsDefaultEcs: chromiumMs / frameworkMedians.DefaultEcs,
    };
});

const dorakuComparison = {
    schemaVersion: 2,
    generatedAt: new Date()
        .toISOString(),
    configuration: dorakuNode.configuration,
    upstreamCommit: dorakuNode.upstreamCommit,
    measuredAt: {
        node: dorakuNode.measuredAt,
        chromium: dorakuBrowser.measuredAt,
        csharp: dorakuCsharp.generatedAtUtc,
    },
    libraries: dorakuCsharp.libraries,
    rows: dorakuComparisonRows,
    methodology:
        'Ratios compare current median timings from these raw suites. Lower than 1 means ForgeECS TS is faster than the named C# adapter for that case. Custom Stopwatch C# harness, not BenchmarkDotNet. No cross-language or universal ECS claim.',
};

const dateTable = modes
    .map(([mode, label]) => {
        return `| ${label} | ${suites.get(mode).measuredAt} | ${browser.get(mode).measuredAt} | [Node JSON](../../bench/optimization/results-node-${mode}.json) | [Chromium JSON](../../bench/optimization/results-chromium-${mode}.json) |`;
    })
    .join('\n');
const staticColumns = ratioCounts('columns', 'StaticECS');
const browserStaticColumns = ratioCounts('columns', 'StaticECS', 'Chromium');
const archColumns = ratioCounts('columns', 'Arch');
const browserArchColumns = ratioCounts('columns', 'Arch', 'Chromium');
const defaultColumns = ratioCounts('columns', 'DefaultEcs');
const browserDefaultColumns = ratioCounts('columns', 'DefaultEcs', 'Chromium');
const systemCaseCount = reference.results.filter((row) => {
    return row.scenario.startsWith('System');
}).length;
const representativeCase = expectedRows.get('SystemWithThreeComponents:0');
const representativeModes = [
    'stable',
    'stable-entity',
    'stable-entity-components',
    'iterator-components',
    'numeric-stable',
    'numeric-stable-entity-components',
    'numeric-iterator-components',
    'columns',
];
const representativeComparisonTable = representativeModes
    .map((mode) => {
        const findCase = (suiteMap) => {
            return suiteMap.get(mode).results.find((candidate) => {
                return key(candidate) === key(representativeCase);
            });
        };
        const nodeRow = findCase(suites);
        const browserRow = findCase(browser);

        return `| ${mode} | ${modesByName.get(mode)} | ${fixed(nodeRow.medianMs)} | ${fixed(nodeRow.nsPerEntity)} | ${fixed(browserRow.medianMs)} | ${fixed(browserRow.nsPerEntity)} |`;
    })
    .join('\n');
const cpuProfileRows = ['entity', 'columns']
    .map((mode) => {
        const profile = cpuProfiles.get(mode);
        const kernelName = mode === 'entity' ? 'runQuery' : 'runColumns';
        const kernel = profile.exclusive.find((entry) => {
            return entry.function === kernelName;
        });

        return `| ${mode} | ${profile.configuration.entities.toLocaleString('en-US')} | ${profile.configuration.iterations.toLocaleString('en-US')} | ${fixed(profile.elapsedMs)} | ${profile.sampleCount} | ${kernel ? `${kernelName} (${kernel.percent.toFixed(2)}%)` : 'kernel sample not observed'} |`;
    })
    .join('\n');
const examplesLink =
    '[примеры руководства](../../bench/optimization/results-documentation-examples.json)';
const churnTable = churn.results
    .map((row) => {
        return `| ${churnLabels[row.mode]} | ${fixed(row.medianMs)} |`;
    })
    .join('\n');
const modeList = modes
    .map(([mode]) => {
        return `\`${mode}\``;
    })
    .join(', ');
const broadLabels = {
    'Query-movement': 'Query movement',
    'composition-churn': 'Composition churn',
    'multi-add-clear': 'Multi add/clear',
    'events-state-dispatch': 'Events and state dispatch',
    'destroy-load': 'Destroy and load',
};
const broadTable = [...broadNodeIndex]
    .map(([name, nodeRow]) => {
        const chromiumRow = broadBrowserIndex.get(name);

        return `| ${broadLabels[name]} | ${fixed(nodeRow.medianElapsedMs)} | ${fixed(chromiumRow.medianElapsedMs)} | ${nodeRow.samples[0].checksum} |`;
    })
    .join('\n');
const mb = (bytes) => {
    return (bytes / (1024 * 1024)).toFixed(2);
};
const text = `# ForgeECS 0.4.0 — тесты, API и производительность

Пакет [ForgeECS](../../package.json) версии **${packageMetadata.version}**. Functional suite: **${functional.passed}/${functional.total}** событий тестов прошли, ошибок ${functional.failed}. Проверки примеров: **${examples.passed}/${examples.total}**. Это единый актуальный раздел результатов. Исходные данные остаются в [raw benchmark JSON](../../bench/optimization/).

## Краткий вывод

Для component records используйте \`query.forEachComponents\` или, если состав обхода должен оставаться фиксированным, \`query.forEachStableComponents\`. Entity callbacks нужны, когда обработчику требуется Entity API. \`query.forEachEntityComponents\` объединяет Entity и typed component аргументы, что удобно при одновременном доступе к GID/связям и полям. \`query.iterateComponents()\` подходит для прямого \`for…of\` по tuples; измеряйте его с реальной работой цикла. Для плотной numeric арифметики сравните callback API с \`query.forEachColumns\`. \`numericComponent\` facade проверяет lifetime/domain при каждом доступе, поэтому object API имеет измеримую цену.

В семи системных cases Node \`columns\` быстрее C# StaticECS в ${staticColumns.faster}/${systemCaseCount}, медленнее в ${staticColumns.slower}/${systemCaseCount}; в Chromium — ${browserStaticColumns.faster}/${systemCaseCount} быстрее и ${browserStaticColumns.slower}/${systemCaseCount} медленнее. Arch быстрее ForgeECS \`columns\` в ${archColumns.slower}/${systemCaseCount} cases Node и ${browserArchColumns.slower}/${systemCaseCount} Chromium. DefaultEcs быстрее \`columns\` в ${defaultColumns.slower}/${systemCaseCount} cases Node и ${browserDefaultColumns.slower}/${systemCaseCount} Chromium. Это результаты конкретных adapters и одинаковых сценариев, без вывода о победе одного языка.

## Матрица измеряемых API

Mode labels в таблицах совпадают с CLI/raw данными; публичные методы написаны в camelCase. Каждый mode имеет 10 cases: три creation, шесть padded/regular system cases и одна multiple-composition system case. Node и Chromium измерены отдельно.

| mode | Публичный API | Контракт и назначение |
|---|---|---|
| \`entity\` | \`query.forEach\` | Entity callback, snapshot candidates и live recheck |
| \`stable-entity\` | \`query.forEachStable\` | Entity callback с запретом структурных изменений |
| \`components\` | \`query.forEachComponents\` | Callback с typed component records |
| \`stable\` | \`query.forEachStableComponents\` | Typed records и structural guard |
| \`numeric-entity\` | \`numericComponent\` + \`query.forEach\` | Entity API и checked numeric views |
| \`numeric-stable-entity\` | \`numericComponent\` + \`query.forEachStable\` | Entity API и views под guard |
| \`numeric-components\` | \`numericComponent\` + \`query.forEachComponents\` | Typed numeric records со snapshot-семантикой |
| \`numeric-stable\` | \`numericComponent\` + \`query.forEachStableComponents\` | Typed numeric records и structural guard |
| \`columns\` | \`query.forEachColumns\` | IDs и typed columns в borrowed callback |
| \`entity-components\` | \`query.forEachEntityComponents\` | Entity вместе с компонентными аргументами |
| \`stable-entity-components\` | \`query.forEachStableEntityComponents\` | Entity и компоненты под structural guard |
| \`numeric-entity-components\` | \`numericComponent\` + \`query.forEachEntityComponents\` | Entity и checked numeric views |
| \`numeric-stable-entity-components\` | \`numericComponent\` + \`query.forEachStableEntityComponents\` | Entity/views под structural guard |
| \`iterator\` | \`for (const entity of query)\` | Entity iteration с snapshot semantics |
| \`iterator-components\` | \`for (const tuple of query.iterateComponents())\` | Component tuple iterator |
| \`numeric-iterator\` | \`numericComponent\` + Entity iterator | Numeric component access через Entity |
| \`numeric-iterator-components\` | \`numericComponent\` + \`query.iterateComponents()\` | Numeric component tuple iterator |

Каждый mode имеет десять cases: три creation, шесть padded/regular system cases и одна multiple-composition system case. Node и Chromium измерены отдельно. Таблицы результатов ниже сгруппированы по callback API и итераторам.
## Node — все 17 режимов

Median миллисекунд на один system pass либо создание 100 000 сущностей. Строки creation одинаково вызывают Entity.add для всех object/facade/iterator modes; \`numericComponent\` добавляет checked view. \`columns\` вызывает Entity.ensure. Iterator не обходится в creation case, поэтому creation не включает стоимость iterator/tuple.

${performanceSections('Node')}

## Chromium — все 17 режимов

Отдельные браузерные прогоны, тот же набор workloads и проверка checksum. Значения Chromium не экстраполируются из Node.

${performanceSections('Chromium')}

## Представительный system case

Median для \`SystemWithThreeComponents\` с padding 0, 100 000 активных entities. \`ns/entity\` нормализован к активным entities. Это одна из семи system конфигураций, полезная для чтения API-overhead; выводы о других workloads делаются по полным таблицам.

| mode | API | Node median ms | Node ns/entity | Chromium median ms | Chromium ns/entity |
|---|---|---:|---:|---:|---:|
${representativeComparisonTable}

## C# adapters и прямые сравнения

C# результаты — отдельная reference-серия custom Stopwatch harness, не BenchmarkDotNet. Дата ${csharp.generatedAtUtc}; .NET ${csharp.runtime.version}; библиотеки StaticECS ${csharp.libraries.staticECS}, Arch ${csharp.libraries.arch}, DefaultEcs ${csharp.libraries.defaultEcs}. Собственный harness включён в репозиторий и описан в [README C#](../../bench/doraku/csharp/README.ru.md). Для его сборки нужен отдельно полученный и разрешённый исходник StaticECS ровно версии 2.2.9. Для C# хранится generatedAtUtc и runtime/library metadata; ForgeECS libraryVersion к C# данным не приписывается.

Сохранены raw timings каждого C# adapter и актуальные ForgeECS варианты в Node и Chromium. В таблицах одинаковые entity count, padding, итерации и checksum. Они сопоставляют конкретные однопоточные реализации, layout и API. Это не сравнение лучших возможных реализаций языков, не вывод про Unity Burst/jobs и не benchmark самой игры.

### C# и ForgeECS в Node

${comparisonTable('Node', ['stable', 'stable-entity-components', 'columns', 'iterator-components', 'numeric-iterator-components'])}

### C# и ForgeECS в Chromium

${comparisonTable('Chromium', ['stable', 'stable-entity-components', 'columns', 'iterator-components', 'numeric-iterator-components'])}

Arch быстрее ForgeECS \`columns\` в ${archColumns.slower}/${systemCaseCount} системных cases Node и ${browserArchColumns.slower}/${systemCaseCount} Chromium; per-case C# и ForgeECS medians остаются в таблицах. Creation вызывает Entity.add для всех режимов, кроме \`columns\` с Entity.ensure. Добавление numeric component создаёт checked view; iterator modes не запускают итерацию в creation cases. Не выводим победителя языка по выбранным adapters.

## Отдельный workload структурных изменений

Эта таблица измеряет отдельный churn workload с 10 000 entities, 100 изменениями membership и полным query pass за frame. Это не часть семи Doraku-подобных сценариев и не прямое сравнение с C#.

| Mode | Median мс/frame |
|---|---:|
${churnTable}

Результаты: ${churn.measuredAt}, ${churn.configuration.warmup} warmup frames, ${churn.configuration.frames} measured frames, ${churn.configuration.samples} samples. Membership churn и cache rebuild способны изменить выбор, основанный на steady-state таблице.

## Смешанные workloads и память

Отдельный broad suite покрывает пять сценариев с 10 000 entities: query/movement, composition churn, Multi add/clear, events/state dispatch и destroy/load. Это практические смешанные workloads с собственными checksum, не замена узким API-матрицам выше. Каждый median ниже — суммарное время 100 iterations после 20 warmup, с тремя samples; snapshot имеет собственную конфигурацию из raw JSON.

| Workload | Node ms | Chromium ms | Checksum |
|---|---:|---:|---:|
${broadTable}

Node сообщает retained heap difference ${mb(broadNode.memory.retainedHeapDifferenceBytes)} MiB между наблюдениями до/после workload с GC, а Chromium — ${mb(broadBrowser.memory.observedHeapDifferenceBytes)} MiB из нестандартного \`performance.memory\` без управляемого GC. Это не allocation totals и эти числа не следует сопоставлять друг с другом. Отдельный V8 sampling estimate равен ${(allocationSample.estimatedAllocatedBytes / (1024 * 1024)).toFixed(1)} MiB при интервале ${allocationSample.samplingIntervalBytes} bytes и ${allocationSample.sampleCount} samples; профиль включает setup, warmup, checks и teardown и не является точным числом выделенных bytes. JS не предоставляет точный эквивалент .NET managed allocated-bytes counter в этих тестах.

Свежие исходники: [Node broad suite](../../bench/results-node-win32.json), [Chromium broad suite](../../bench/results-chromium-win32.json), [Node allocation sampling](../../bench/results-allocations-node-win32.json). У retained heap, sampled allocation estimate и C# managed allocation разные определения и окна наблюдения. Их нельзя сводить к одной метрике.

Legacy Doraku-подобный протокол также переснят на текущей машине. Его raw результаты и [сравнение C# adapters с TS](../../bench/doraku/results-comparison.json) сгенерированы из Node, Chromium и custom Stopwatch C# raw suites. Этот протокол использует общий ForgeECS adapter, а не все 17 вариантов API выше.

## Интерпретация стоимости и выбор API

- **Object components** удобны для mixed/domain данных и обычной feature-логики. \`query.forEachComponents\` передаёт records, а \`query.forEachEntityComponents\` добавляет Entity для GID, relations и entity methods.
- **Stable variants** запрещают structural mutation в callback и удерживают состав прохода. Они не гарантируют выигрыш при высокой частоте structural changes.
- **numericComponent checked views** проверяют lifetime и numeric domain, обеспечивая объектный доступ к column storage. Эти проверки и accessor calls входят в стоимость массового прохода.
- **Columns** дают прямую TypedArray арифметику и требуют соблюдать borrowed lifetime и диапазоны записей. Это хороший кандидат для профилированных горячих numeric kernels.
- **for-of modes** удобны для последовательного обхода. \`query.iterateComponents()\` передаёт tuples, а Entity iterator даёт полный Entity API. Итераторная обвязка отражена в отдельных строках, сопоставляйте её с фактической работой тела цикла.
- **Tuple и combined callbacks** могут объединять Entity с компонентами, но shape callback, проверка guard и materialization имеют цену. Смотрите \`entity-components\` и stable/numeric counterparts рядом с одиночными API.
- **Создание** использует Entity.add во всех режимах, кроме \`columns\`, который вызывает Entity.ensure. Добавление numeric component материализует checked view; обход iterator в creation case не выполняется.
- **GC и память** не представлены как ноль. JS allocatedBytes недоступен и в raw JSON имеет null. Вызов GC между samples не означает отсутствие churn или retained memory внутри workload.

Benchmark не включает physics, rendering, Unity integration, Burst, wasm либо полную игру. Все 10 cases и 5 samples полезны для практической картины, но не заменяют статистическую модель и профиль приложения.

## CPU profiles

Profiles собраны отдельно от throughput suites и описывают только sampled CPU attribution для двух выбранных kernels. Их wall time нельзя сравнивать с timings таблиц выше.

| mode | Entities | Iterations | Profiled wall ms | CPU samples | Kernel frame sample share |
|---|---:|---:|---:|---:|---|
${cpuProfileRows}

\`entity\` профиль использует 100 000 entities и 500 iterations; \`columns\` — 10 000 entities и 10 000 iterations. Они отвечают разным profiling workloads. Это диагностические профили, не benchmark throughput и не сравнение режимов.

## Функциональная проверка и примеры

Functional suite запускается без \`test/doraku.test.mjs\`, поскольку этот файл относится к протоколу benchmark. Отчёт включает число реальных test pass/fail events. Полный список test-case имён остаётся в [raw functional result](../../bench/optimization/results-functional-tests.json), чтобы этот раздел сохранял компактный итог.

${functional.passed} functional events прошли из ${functional.total}, Node ${functional.node}, время ${functional.measuredAt}. ${examples.passed} из ${examples.total} documentation examples прошли strict TypeScript и runtime execution. Проверены API-контракты, snapshot/stable guards, query operators, numeric domain/lifetime, events, state, graph и batch/copy. ${examplesLink}.

## Методика и происхождение результатов

- Node ${reference.runtime.node}, V8 ${reference.runtime.v8}, ${reference.runtime.cpu.trim()}, ${reference.runtime.logicalCpus} logical CPUs. Chromium suite содержит runtime metadata в каждом raw JSON.
- 100 000 matching entities. Padding 10 означает 1 100 000 total entities. В каждом mode десять cases, пять независимых samples, десять warmup passes и двадцать измеренных iterations. Creation использует два warmup batch и отдельные fresh-world samples.
- Setup, validation, warmup и cleanup вне system-pass timing. Median нормализована на один pass. Cross-mode comparisons проверяют case set, entity totals, iterations и checksum.
- Каждый Node и Chromium JSON обязан совпасть с версией package.json (${packageMetadata.version}). C# идентифицируется собственными library/runtime versions и generatedAtUtc.
- C# использует custom Stopwatch harness, ForgeECS — Node/Chromium timers. Измерения последовательные, не статистический тест значимости.
- Все suites связаны одним refreshRunId и commit metadata; для Node/Chromium core modes также проверяется единый source hash. Supplemental harness проверяет те же публичные результаты, но имеет собственный source hash после двух пред-timing исправлений: churn verifier перешёл на numeric descriptors для columns, а локальная переменная state переименована против TDZ; timed loops не менялись. После замеров оба supplemental harness-файла отформатированы Prettier без изменения поведения; raw сохраняют hash измеренных исходников.

## Даты и raw suites

| mode | Node UTC | Chromium UTC | Node results | Chromium results |
|---|---|---|---|---|
${dateTable}

C# raw: [results-csharp-current.json](../../bench/optimization/results-csharp-current.json). Churn raw: [results-churn-node.json](../../bench/optimization/results-churn-node.json). Functional raw: [results-functional-tests.json](../../bench/optimization/results-functional-tests.json).

## Воспроизведение

Обычная установка и проверки пакета не требуют .NET или Unity checkout. Обновление сравнительной C# reference-серии — опциональная benchmark-процедура. Harness находится в репозитории, но его сборке нужен отдельно полученный и разрешённый исходник StaticECS 2.2.9. Подробности и команда с \`-p:StaticEcsSource=...\` приведены в [README C# harness](../../bench/doraku/csharp/README.ru.md). После его сборки \`pnpm bench:refresh\` запускается на одной машине без параллельных workloads. Refresh генерирует Node/Chromium API matrix, C# reference, broad workloads, memory sampling и CPU profiles. Эта процедура не входит в обычные проверки ForgeECS. После неё:

\`\`\`powershell
pnpm bench:refresh
pnpm typecheck
pnpm test
pnpm docs:check
pnpm docs:report
pnpm docs:links
pnpm lint
pnpm format:check
\`\`\`

Пакет использует TypeScript ${packageMetadata.devDependencies['@typescript/native']} и pnpm ${packageMetadata.packageManager}. Все mode: ${modeList}. Node/Chromium raw suites хранятся отдельно в \`bench/optimization/results-<runtime>-<mode>.json\`. Полная документация: [07 Numeric Components](07-numeric-components.ru.md), [08 Queries](08-queries.ru.md), [20 Storage and Performance](20-storage-and-performance.ru.md), [23 API Reference](23-api-reference.ru.md).

---

[← Справочник экспортов](23-api-reference.ru.md) · [Оглавление](README.ru.md) · [Хранилища и память](20-storage-and-performance.ru.md)
`;

const reportUrl = new URL('full-docs/24-benchmarks.ru.md', import.meta.url);
const reportPath = fileURLToPath(reportUrl);
const formattedReport = await prettier.format(text, {
    ...(await prettier.resolveConfig(reportPath)),
    filepath: reportPath,
});
const comparisonSummary = {
    schemaVersion: 1,
    libraryVersion: packageMetadata.version,
    generatedAt: new Date()
        .toISOString(),
    csharpGeneratedAtUtc: csharp.generatedAtUtc,
    configuration: expectedConfig,
    systemCaseCount,
    refreshRunId,
    sourceGitCommit,
    sourceGitDirty,
    runtimes: Object.fromEntries(
        ['Node', 'Chromium'].map((runtime) => {
            return [
                runtime.toLowerCase(),
                Object.fromEntries(
                    modes.map(([mode]) => {
                        return [
                            mode,
                            Object.fromEntries(
                                frameworks.map((framework) => {
                                    return [
                                        framework,
                                        ratioCounts(mode, framework, runtime),
                                    ];
                                }),
                            ),
                        ];
                    }),
                ),
            ];
        }),
    ),
    csharpLibraries: csharp.libraries,
    methodology:
        'Ratios use seven current system-case medians. A ratio below 1 means ForgeECS median is lower than the named C# adapter for that case. Not a cross-language leaderboard or significance test.',
};
const summaryUrl = new URL(
    '../bench/optimization/results-comparison.json',
    import.meta.url,
);

await writeFile(reportUrl, formattedReport);
await writeFile(summaryUrl, JSON.stringify(comparisonSummary, null, 2) + '\n');
await writeFile(
    new URL('../bench/doraku/results-comparison.json', import.meta.url),
    JSON.stringify(dorakuComparison, null, 2) + '\n',
);
console.log(
    `full-docs/24-benchmarks.ru.md: ${functional.passed}/${functional.total} functional events; 17 Node + 17 Chromium modes; C# reference validated`,
);
