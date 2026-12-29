import {
    all,
    component,
    createWorld,
    event,
    multiComponent,
    relation,
    state,
    StateBase,
    tag,
} from '../dist/src/index.js';

const samples = 3;

/** Prevents accidentally measuring an empty loop or a fractional operation count. */
function whole(value, name, minimum) {
    if (!Number.isSafeInteger(value) || value < minimum) {
        throw new RangeError(`${name} must be an integer >= ${minimum}`);
    }

    return value;
}

/** Каждый sample имеет независимый setup; warm-up, проверки и cleanup вне таймера. */
function measure(name, iterations, warmup, units, create) {
    const readings = [];

    for (let sample = 0; sample < samples; sample++) {
        const fixture = create();

        try {
            for (let i = 0; i < warmup; i++) {
                fixture.step();
            }

            const start = performance.now();

            for (let i = 0; i < iterations; i++) {
                fixture.step();
            }

            const elapsedMs = performance.now() - start;
            const checksum = fixture.verify(iterations + warmup);

            readings.push({ elapsedMs, checksum });
        } finally {
            fixture.dispose();
        }
    }

    if (
        readings.some((value) => {
            return value.checksum !== readings[0].checksum;
        })
    ) {
        throw new Error(`${name}: nondeterministic checksum`);
    }

    const elapsed = readings
        .map((value) => {
            return value.elapsedMs;
        })
        .sort((a, b) => {
            return a - b;
        });

    return {
        name,
        medianElapsedMs: elapsed[1],
        iterations,
        warmup,
        units,
        samples: readings,
    };
}

/** Один и тот же deterministic workload запускается в Node и Chromium без bundler. */
export function runWorkload({ entities = 10000, iterations = 100, warmup = 20 } = {}) {
    whole(entities, 'entities', 1);
    whole(iterations, 'iterations', 1);
    whole(warmup, 'warmup', 0);

    const results = [];

    results.push(
        measure(
            'Query-movement',
            iterations,
            warmup,
            { entityVisits: entities * iterations },
            () => {
                const position = component(() => {
                    return { x: 0, y: 0 };
                });
                const velocity = component(() => {
                    return { x: 1, y: -1 };
                });
                const world = createWorld();

                world.types.component(position)
                    .component(velocity);
                world.initialize();

                for (let i = 0; i < entities; i++) {
                    world
                        .newEntity()
                        .set(position, { x: 0, y: 0 })
                        .set(velocity, { x: 1, y: -1 });
                }

                const query = world.query(all(position, velocity));
                const move = (entity) => {
                    const positionValue = entity.ref(position);
                    const velocityValue = entity.read(velocity);

                    positionValue.x += velocityValue.x;
                    positionValue.y += velocityValue.y;
                };

                return {
                    step: () => {
                        return query.forEach(move);
                    },
                    verify: (steps) => {
                        let checksum = 0;
                        let count = 0;

                        query.forEach((entity) => {
                            const positionValue = entity.read(position);

                            if (positionValue.x !== steps || positionValue.y !== -steps) {
                                throw new Error('Movement value mismatch');
                            }

                            checksum += positionValue.x - positionValue.y;
                            count++;
                        });

                        if (count !== entities) {
                            throw new Error('Movement Query missed entities');
                        }

                        return checksum;
                    },
                    dispose: () => {
                        return world.dispose();
                    },
                };
            },
        ),
    );

    results.push(
        measure(
            'composition-churn',
            iterations,
            warmup,
            {
                componentSets: entities * iterations,
                componentDeletes: entities * iterations,
                tagSets: entities * iterations,
                tagDeletes: entities * iterations,
            },
            () => {
                const temporary = component(() => {
                    return { value: 0 };
                });
                const marked = tag();
                const world = createWorld();

                world.types.component(temporary)
                    .tag(marked);
                world.initialize();

                const targets = Array.from({ length: entities }, () => {
                    return world.newEntity();
                });
                let completed = 0;

                return {
                    step: () => {
                        for (const entity of targets) {
                            entity.set(temporary, { value: 1 });
                            entity.delete(temporary);
                            entity.setTag(marked);
                            entity.delete(marked);
                        }

                        completed++;
                    },
                    verify: (steps) => {
                        if (
                            completed !== steps ||
                            targets.some((entity) => {
                                return entity.has(temporary) || entity.has(marked);
                            })
                        ) {
                            throw new Error('Composition churn left a component or tag');
                        }

                        return completed * entities * 4;
                    },
                    dispose: () => {
                        return world.dispose();
                    },
                };
            },
        ),
    );

    results.push(
        measure(
            'multi-add-clear',
            iterations,
            warmup,
            { recordsAdded: entities * iterations * 2, clears: entities * iterations },
            () => {
                const hit = multiComponent(() => {
                    return { amount: 0, radius: 0 };
                });
                const world = createWorld();

                world.types.multi(hit);
                world.initialize();

                const targets = Array.from({ length: entities }, () => {
                    return (
                        world.newEntity()
                            .multi(hit)
                    );
                });
                let checksum = 0;

                return {
                    step: () => {
                        for (const hits of targets) {
                            hits.add({ amount: 1, radius: 1 });
                            hits.add({ amount: 2, radius: 2 });
                            checksum += hits.get(0).amount + hits.get(1).amount;
                            hits.clear();
                        }
                    },
                    verify: (steps) => {
                        if (
                            checksum !== steps * entities * 3 ||
                            targets.some((hits) => {
                                return hits.length !== 0;
                            })
                        ) {
                            throw new Error('Multi checksum or active length mismatch');
                        }

                        return checksum;
                    },
                    dispose: () => {
                        return world.dispose();
                    },
                };
            },
        ),
    );

    const batchSize = Math.min(entities, 1000);

    results.push(
        measure(
            'events-state-dispatch',
            iterations,
            warmup,
            {
                eventsSent: batchSize * iterations,
                eventDeliveries: batchSize * iterations * 2,
                stateBatches: iterations,
            },
            () => {
                class Counter extends StateBase {
                    constructor() {
                        super({ count: 0 }, 1);
                    }

                    increment(value) {
                        this.setField('count', this.read().count + value, 1);
                    }
                }

                const counterState = state(
                    () => {
                        return new Counter();
                    },
                    { stableId: 'bench.workload.counter-state' },
                );
                const increment = event();
                const world = createWorld();
                const counterStateInstance = world.state.register(counterState);

                world.initialize();

                const apply = world.registerEventReceiver(increment);
                const observe = world.registerEventReceiver(increment);
                const changed = world.registerEventReceiver(counterState.changedEvent);
                let observed = 0;
                let batches = 0;
                const applyValue = (event) => {
                    return counterStateInstance.increment(event.value.amount);
                };
                const observeValue = (event) => {
                    observed += event.value.amount;
                };
                const observeChange = (event) => {
                    if (
                        event.value.state !== counterStateInstance ||
                        event.value.dirty !== 1
                    ) {
                        throw new Error('state descriptor mismatch');
                    }

                    batches++;
                };

                return {
                    step: () => {
                        for (let i = 0; i < batchSize; i++) {
                            world.sendEvent(increment, { amount: 1 });
                        }

                        apply.forEach(applyValue);
                        observe.forEach(observeValue);
                        world.state.dispatch();
                        changed.forEach(observeChange);
                    },
                    verify: (steps) => {
                        if (
                            counterStateInstance.read().count !== steps * batchSize ||
                            observed !== steps * batchSize ||
                            batches !== steps ||
                            world.state.hasChanges()
                        ) {
                            throw new Error(
                                'event receiver or dirty barrier checksum mismatch',
                            );
                        }

                        return observed + counterStateInstance.read().count + batches;
                    },
                    dispose: () => {
                        return world.dispose();
                    },
                };
            },
        ),
    );

    const snapshotEntities = Math.min(entities, 500);
    const snapshotIterations = Math.min(iterations, 10);
    const snapshotWarmup = Math.min(warmup, 2);

    results.push(
        measure(
            'destroy-load',
            snapshotIterations,
            snapshotWarmup,
            {
                entitiesRestored: snapshotEntities * snapshotIterations,
                loadCycles: snapshotIterations,
            },
            () => {
                let nativeHandles = 0;
                const body = component(
                    () => {
                        return { area: 10 };
                    },
                    {
                        stableId: 'bench.body',
                        onAdd: () => {
                            return nativeHandles++;
                        },
                        onDelete: () => {
                            return nativeHandles--;
                        },
                    },
                );
                const hit = multiComponent(
                    () => {
                        return { radius: 1 };
                    },
                    { stableId: 'bench.hit' },
                );
                const link = relation({ many: true, stableId: 'bench.link' });

                class PersistentState extends StateBase {
                    constructor() {
                        super({ ticks: 42 }, 1);
                    }

                    setTicks(value) {
                        this.setField('ticks', value, 1);
                    }
                }

                const stateDescriptor = state(
                    () => {
                        return new PersistentState();
                    },
                    { stableId: 'bench.state' },
                );
                const world = createWorld();

                world.types.component(body)
                    .multi(hit)
                    .relation(link);

                const stateInstance = world.state.register(stateDescriptor);

                world.initialize();

                const targets = Array.from({ length: snapshotEntities }, () => {
                    const entity = world.newEntity()
                        .set(body, { area: 10 });

                    entity.multi(hit)
                        .add({ radius: 1 });

                    return entity;
                });

                for (let i = 0; i < targets.length; i++) {
                    targets[i].link(link, targets[(i + 1) % targets.length]);
                }

                const snapshot = world.save();
                const query = world.query(all(body));
                let cycles = 0;

                return {
                    step: () => {
                        stateInstance.setTicks(cycles + 100);
                        query.forEach((entity) => {
                            return entity.destroy();
                        });

                        if (nativeHandles !== 0) {
                            throw new Error('Native handles remain after destroy');
                        }

                        world.load(snapshot);
                        cycles++;
                    },
                    verify: (steps) => {
                        if (
                            cycles !== steps ||
                            nativeHandles !== snapshotEntities ||
                            world.entityCount !== snapshotEntities ||
                            targets.some((entity) => {
                                return entity.isAlive;
                            }) ||
                            world.state.get(stateDescriptor) !== stateInstance ||
                            world.getResource(stateDescriptor.resource) !==
                                stateInstance ||
                            stateInstance.read().ticks !== 42
                        ) {
                            throw new Error('Load lifecycle or state identity mismatch');
                        }

                        let checksum = 0;

                        query.forEach((entity) => {
                            const links = entity.targets(link);

                            if (
                                links.length !== 1 ||
                                !world.resolve(links[0]) ||
                                entity.multi(hit).length !== 1
                            ) {
                                throw new Error('Loaded GID link or Multi is invalid');
                            }

                            checksum += entity.read(body).area;
                        });

                        return checksum + cycles + stateInstance.read().ticks;
                    },
                    dispose: () => {
                        world.dispose();

                        if (nativeHandles !== 0) {
                            throw new Error(
                                'Native handle leak after benchmark teardown',
                            );
                        }
                    },
                };
            },
        ),
    );

    return {
        framework: 'ForgeECS',
        libraryVersion: '0.4.0',
        schemaVersion: 1,
        configuration: {
            entities,
            iterations,
            warmup,
            samples,
            snapshotEntities,
            snapshotIterations,
            snapshotWarmup,
        },
        methodology:
            'Setup, warm-up, post-run correctness checks and disposal excluded; median of three independent samples. In-loop counters and defensive checks remain inside timings. destroy-load includes JSON parse/validation and handle-zero assertion. No frame-rate claim.',
        correctness: {
            deterministicChecksums: true,
            nativeHandleBaselineAfterDispose: 0,
        },
        results,
    };
}
