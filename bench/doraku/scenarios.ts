import { all, component, createWorld } from '../../src/index.js';
import type { Entity, Query, World } from '../../src/index.js';

/** Scenario sources are fixed; the adapter aligns arithmetic and padding across all frameworks. */
export const upstreamCommit = 'e04b02726a8332015ee02efa8d1287cefe418c8a';

export type Scenario =
    | 'CreateEntityWithOneComponent'
    | 'CreateEntityWithTwoComponents'
    | 'CreateEntityWithThreeComponents'
    | 'SystemWithOneComponent'
    | 'SystemWithTwoComponents'
    | 'SystemWithThreeComponents'
    | 'SystemWithTwoComponentsMultipleComposition';

export interface BenchmarkConfiguration {
    readonly entityCount: number;

    readonly warmup: number;

    readonly iterations: number;

    readonly samples: number;

    readonly creationWarmup: number;
}

export const defaultConfiguration: BenchmarkConfiguration = {
    entityCount: 100000,
    warmup: 10,
    iterations: 20,
    samples: 5,
    creationWarmup: 2,
};

interface Case {
    readonly scenario: Scenario;

    readonly components: 1 | 2 | 3;

    readonly entityPadding: number;

    readonly create: boolean;

    readonly multiple: boolean;
}

export interface Sample {
    readonly elapsedMs: number;

    readonly totalElapsedMs: number;

    readonly allocatedBytes: null;

    readonly totalAllocatedBytes: null;

    readonly checksum: number;
}

export interface CaseResult {
    readonly framework: 'ForgeECS';

    readonly scenario: Scenario;

    readonly entityCount: number;

    readonly entityPadding: number;

    readonly totalEntities: number;

    readonly iterationsPerSample: number;

    readonly samples: readonly Sample[];

    readonly meanMs: number;

    readonly medianMs: number;

    readonly stdDevMs: number;

    readonly nsPerEntity: number;
}

export interface SuiteResult {
    readonly framework: 'ForgeECS';

    readonly libraryVersion: '0.4.0';

    readonly schemaVersion: 1;

    readonly upstreamCommit: string;

    readonly configuration: BenchmarkConfiguration;

    readonly methodology: string;

    readonly results: readonly CaseResult[];
}

export interface RunOptions extends Partial<BenchmarkConfiguration> {
    readonly collect?: () => void;

    readonly onCase?: (result: CaseResult) => void;
}

const c1 = component(() => {
    return { value: 0 };
});
const c2 = component(() => {
    return { value: 0 };
});
const c3 = component(() => {
    return { value: 0 };
});
const markers = [
    component(() => {
        return {};
    }),
    component(() => {
        return {};
    }),
    component(() => {
        return {};
    }),
    component(() => {
        return {};
    }),
] as const;
const creationNames = [
    'CreateEntityWithOneComponent',
    'CreateEntityWithTwoComponents',
    'CreateEntityWithThreeComponents',
] as const;
const systemNames = [
    'SystemWithOneComponent',
    'SystemWithTwoComponents',
    'SystemWithThreeComponents',
] as const;
const cases: Case[] = [];

for (const components of [1, 2, 3] as const) {
    cases.push({
        scenario: creationNames[components - 1]!,
        components,
        entityPadding: 0,
        create: true,
        multiple: false,
    });
}

for (const components of [1, 2, 3] as const) {
    for (const entityPadding of [0, 10]) {
        cases.push({
            scenario: systemNames[components - 1]!,
            components,
            entityPadding,
            create: false,
            multiple: false,
        });
    }
}

cases.push({
    scenario: 'SystemWithTwoComponentsMultipleComposition',
    components: 2,
    entityPadding: 0,
    create: false,
    multiple: true,
});

/** The fixture creates no wrappers or queries inside the measured system loop. */
class Fixture {
    readonly world: World = createWorld();

    private query: Query;

    private readonly update: (entity: Entity) => void;

    private disposed = false;

    constructor(
        private readonly testCase: Case,
        private readonly count: number,
    ) {
        this.world.types.component(c1);

        if (testCase.components >= 2) {
            this.world.types.component(c2);
        }

        if (testCase.components >= 3) {
            this.world.types.component(c3);
        }

        if (testCase.multiple) {
            for (const marker of markers) {
                this.world.types.component(marker);
            }
        }

        this.world.initialize();

        const components =
            testCase.components === 1
                ? [c1]
                : testCase.components === 2
                  ? [c1, c2]
                  : [c1, c2, c3];

        this.query = this.world.query(all(...components));
        this.update =
            testCase.components === 1
                ? (e) => {
                      e.ref(c1).value++;
                  }
                : testCase.components === 2
                  ? (e) => {
                        e.ref(c1).value += e.read(c2).value;
                    }
                  : (e) => {
                        e.ref(c1).value += e.read(c2).value + e.read(c3).value;
                    };

        if (!testCase.create) {
            this.populate();
        }
    }

    /** Entity creation and adding default components are fully included in the create-case timer. */
    create(): void {
        const components = this.testCase.components;

        for (let i = 0; i < this.count; i++) {
            const entity = this.world.newEntity();

            entity.add(c1);

            if (components >= 2) {
                entity.add(c2);
            }

            if (components >= 3) {
                entity.add(c3);
            }
        }
    }

    step(): void {
        this.query.forEach(this.update);
    }

    /** Padding structure follows the upstream DefaultEcs scalar adapter; active c2/c3 values are 1. */
    private populate(): void {
        const { components, entityPadding, multiple } = this.testCase;

        for (let i = 0; i < this.count; i++) {
            for (let padding = 0; padding < entityPadding; padding++) {
                const entity = this.world.newEntity();

                if (components === 2) {
                    entity.add(padding % 2 === 0 ? c1 : c2);
                }

                if (components === 3) {
                    entity.add(padding % 3 === 0 ? c1 : padding % 3 === 1 ? c2 : c3);
                }
            }

            const entity = this.world.newEntity();

            entity.add(c1);

            if (components >= 2) {
                entity.set(c2, { value: 1 });
            }

            if (components >= 3) {
                entity.set(c3, { value: 1 });
            }

            if (multiple) {
                entity.add(markers[i % 4]!);
            }
        }
    }

    verify(steps: number): number {
        const { components, entityPadding, create, multiple } = this.testCase;
        const expected = create ? 0 : steps * (components === 3 ? 2 : 1);
        let matches = 0;
        let checksum = 0;
        const seen = new Set<number>();

        this.query.forEach((entity) => {
            if (seen.has(entity.id)) {
                throw new Error('Duplicate entity in Query');
            }

            seen.add(entity.id);

            const value = entity.read(c1).value;

            if (value !== expected) {
                throw new Error(`${this.testCase.scenario}: c1 mismatch`);
            }

            if (components >= 2 && entity.read(c2).value !== (create ? 0 : 1)) {
                throw new Error('c2 mismatch');
            }

            if (components >= 3 && entity.read(c3).value !== (create ? 0 : 1)) {
                throw new Error('c3 mismatch');
            }

            if (multiple) {
                let markerCount = 0;

                for (const marker of markers) {
                    if (entity.has(marker)) {
                        markerCount++;
                    }
                }

                if (markerCount !== 1) {
                    throw new Error('Entity must have exactly one composition marker');
                }
            }

            matches++;
            checksum += value + 1;
        });

        if (
            matches !== this.count ||
            this.world.entityCount !== this.count * (entityPadding + 1)
        ) {
            throw new Error('Entity/Query count mismatch');
        }

        // Все частичные padding-компоненты должны остаться нулевыми, не только c1.
        if (!create && entityPadding > 0) {
            const types = [c1, c2, c3];

            for (let index = 0; index < components; index++) {
                let paddingCount = 0;

                this.world.query(all(types[index]!))
                    .forEach((entity) => {
                        if (seen.has(entity.id)) {
                            return;
                        }

                        if (entity.read(types[index]!).value !== 0) {
                            throw new Error('Padding mutated');
                        }

                        paddingCount++;
                    });

                const expectedPadding =
                    components === 1
                        ? 0
                        : this.count *
                          (Math.floor((entityPadding - 1 - index) / components) + 1);

                if (paddingCount !== expectedPadding) {
                    throw new Error('Padding count mismatch');
                }
            }
        }

        if (multiple) {
            for (let marker = 0; marker < 4; marker++) {
                let count = 0;

                this.world.query(all(c1, c2, markers[marker]!))
                    .forEach(() => {
                        return count++;
                    });

                const expectedGroup =
                    Math.floor(this.count / 4) + (marker < this.count % 4 ? 1 : 0);

                if (count !== expectedGroup) {
                    throw new Error('Multiple composition did not produce four groups');
                }
            }
        }

        return checksum;
    }

    dispose(): void {
        if (!this.disposed) {
            this.disposed = true;
            this.world.dispose();
        }
    }
}

/** Сопоставимый custom harness; это не BenchmarkDotNet и не historical leaderboard. */
export function runDorakuSuite(options: RunOptions = {}): SuiteResult {
    const configuration: BenchmarkConfiguration = {
        entityCount: options.entityCount ?? defaultConfiguration.entityCount,
        warmup: options.warmup ?? defaultConfiguration.warmup,
        iterations: options.iterations ?? defaultConfiguration.iterations,
        samples: options.samples ?? defaultConfiguration.samples,
        creationWarmup: options.creationWarmup ?? defaultConfiguration.creationWarmup,
    };

    for (const [key, value] of Object.entries(configuration)) {
        if (
            !Number.isSafeInteger(value) ||
            value < (key === 'warmup' || key === 'creationWarmup' ? 0 : 1)
        ) {
            throw new RangeError(`Invalid ${key}`);
        }
    }

    const results: CaseResult[] = [];

    for (const testCase of cases) {
        const samples: Sample[] = [];

        if (testCase.create) {
            for (let i = 0; i < configuration.creationWarmup; i++) {
                const fixture = new Fixture(testCase, configuration.entityCount);

                try {
                    fixture.create();
                    fixture.verify(0);
                } finally {
                    fixture.dispose();
                }

                options.collect?.();
            }
        }

        const iterations = testCase.create ? 1 : configuration.iterations;

        for (let i = 0; i < configuration.samples; i++) {
            options.collect?.();

            const fixture = new Fixture(testCase, configuration.entityCount);

            try {
                if (!testCase.create) {
                    for (let step = 0; step < configuration.warmup; step++) {
                        fixture.step();
                    }
                }

                const start = performance.now();

                if (testCase.create) {
                    fixture.create();
                } else {
                    for (let step = 0; step < iterations; step++) {
                        fixture.step();
                    }
                }

                const totalElapsedMs = performance.now() - start;
                const checksum = fixture.verify(
                    testCase.create ? 0 : configuration.warmup + iterations,
                );

                samples.push({
                    elapsedMs: totalElapsedMs / iterations,
                    totalElapsedMs,
                    allocatedBytes: null,
                    totalAllocatedBytes: null,
                    checksum,
                });
            } finally {
                fixture.dispose();
            }

            options.collect?.();
        }

        if (
            samples.some((s) => {
                return s.checksum !== samples[0]!.checksum;
            })
        ) {
            throw new Error('Nondeterministic checksum');
        }

        const times = samples
            .map((s) => {
                return s.elapsedMs;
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
                ? times[times.length >>> 1]!
                : (times[times.length / 2 - 1]! + times[times.length / 2]!) / 2;
        const stdDevMs =
            times.length > 1
                ? Math.sqrt(
                      times.reduce((sum, value) => {
                          return sum + (value - meanMs) ** 2;
                      }, 0) /
                          (times.length - 1),
                  )
                : 0;
        const result: CaseResult = {
            framework: 'ForgeECS',
            scenario: testCase.scenario,
            entityCount: configuration.entityCount,
            entityPadding: testCase.entityPadding,
            totalEntities: configuration.entityCount * (testCase.entityPadding + 1),
            iterationsPerSample: iterations,
            samples,
            meanMs,
            medianMs,
            stdDevMs,
            nsPerEntity: (medianMs * 1e6) / configuration.entityCount,
        };

        results.push(result);
        options.onCase?.(result);
    }

    return {
        framework: 'ForgeECS',
        libraryVersion: '0.4.0',
        schemaVersion: 1,
        upstreamCommit: upstreamCommit,
        configuration,
        methodology:
            'Adapted Doraku scalar workloads, equal values/padding across frameworks. Fresh fixture per sample, setup/warm-up/checks/cleanup excluded. elapsedMs is one creation batch or one complete system pass. Mean/median and sample standard deviation; JS allocations unavailable, not zero.',
        results,
    };
}
