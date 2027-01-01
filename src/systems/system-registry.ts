import type { EventDef } from '../descriptors.js';
import type { EventReceiver } from '../events.js';
import type { World } from '../world.js';
import { getSystemMetadata } from './system-metadata.js';
import {
    systemRunnerFactory,
    type CallOnceSystem,
    type EventHandler,
    type EventSystem,
    type System,
    type SystemExecutionObservation,
    type SystemInput,
    type SystemMetadata,
    type SystemPhase,
    type SystemRegistrationInfo,
} from './system-types.js';

type Phase = SystemPhase;
type ExecutionObserver = (entry: SystemExecutionObservation) => void;

interface SystemEntry {
    readonly phase: Phase;

    readonly order: number;

    readonly sequence: number;

    system: System;

    attempted: boolean;

    destroyed: boolean;
}

type SystemInstrumenter = (wrap: (system: System) => System) => () => void;

interface ExecutionProfile {
    readonly observers: Set<ExecutionObserver>;
    readonly restore: (() => void)[];
    notifying: boolean;
}

// Диагностические таблицы создаются только при первом использовании.
let executionProfiles: WeakMap<SystemRegistry, ExecutionProfile> | undefined;
let registrationInfos: WeakMap<SystemEntry, SystemRegistrationInfo> | undefined;
let entryMetadata: WeakMap<SystemEntry, SystemMetadata> | undefined;
let entryInstrumenters: WeakMap<SystemEntry, SystemInstrumenter> | undefined;

/** System groups use numeric order, then registration order. */
export class SystemRegistry {
    private readonly entries: SystemEntry[] = [];

    /** Возвращает записи регистраций без изменения порядка выполнения. */
    getRegistrations(): readonly SystemRegistrationInfo[] {
        return (
            this.entries
                .map((entry) => {
                    return this.registrationInfo(entry);
                })
                .sort((a, b) => {
                    return a.sequence - b.sequence;
                })
        );
    }

    /** Создаёт неизменяемую запись только при первом чтении. */
    private registrationInfo(entry: SystemEntry): SystemRegistrationInfo {
        const cache = (registrationInfos ??= new WeakMap());
        let info = cache.get(entry);

        if (!info) {
            const details = entryMetadata?.get(entry);

            info = Object.freeze({
                id: entry.sequence,
                phase: entry.phase,
                order: entry.order,
                sequence: entry.sequence,
                ...(details?.name === undefined ? {} : { name: details.name }),
                ...(details?.description === undefined
                    ? {}
                    : { description: details.description }),
            });
            cache.set(entry, info);
        }

        return info;
    }

    /** Подключает измерение вызовов. Последняя отписка восстанавливает исходные функции. */
    observeExecutions(observer: ExecutionObserver): () => void {
        this.assertOpen();

        if (typeof observer !== 'function') {
            throw new TypeError('Expected a system observer');
        }

        const subscription: ExecutionObserver = (entry) => {
            return observer(entry);
        };

        const profiles = (executionProfiles ??= new WeakMap());
        let profile = profiles.get(this);

        if (!profile) {
            profile = { observers: new Set(), restore: [], notifying: false };
            profiles.set(this, profile);

            for (const entry of this.entries) {
                this.instrumentEntry(entry, profile);
            }
        }

        profile.observers.add(subscription);
        const activeProfile = profile;

        return () => {
            activeProfile.observers.delete(subscription);

            if (
                activeProfile.observers.size === 0 &&
                profiles.get(this) === activeProfile
            ) {
                this.restoreExecutions(activeProfile);
            }
        };
    }

    /** Устанавливает обёртку вне обычного цикла систем. */
    private instrumentEntry(entry: SystemEntry, profile: ExecutionProfile): void {
        const wrap = (original: System): System => {
            return {
                update: (dt, world) => {
                    if (profile.notifying) {
                        original.update(dt, world);

                        return;
                    }

                    const start = performance.now();
                    let failed = false;
                    let failure: unknown;

                    try {
                        original.update(dt, world);
                    } catch (error) {
                        failed = true;
                        failure = error;

                        throw error;
                    } finally {
                        const observation: SystemExecutionObservation = {
                            system: this.registrationInfo(entry),
                            durationMs: performance.now() - start,
                            ...(failed ? { error: failure } : {}),
                        };

                        if (!profile.notifying) {
                            profile.notifying = true;

                            try {
                                for (const observer of [...profile.observers]) {
                                    try {
                                        observer(observation);
                                    } catch {
                                        /* Диагностика изолирована. */
                                    }
                                }
                            } finally {
                                profile.notifying = false;
                            }
                        }
                    }
                },
                init: (world) => {
                    return original.init?.(world);
                },
                destroy: (world) => {
                    return original.destroy?.(world);
                },
            };
        };

        const instrument = entryInstrumenters?.get(entry);

        if (instrument) {
            profile.restore.push(instrument(wrap));
        } else {
            const original = entry.system;

            if (entry.phase === 'once') {
                const measured = wrap({
                    update: (_dt, world) => {
                        return original.init?.(world);
                    },
                });

                entry.system = {
                    init: (world) => {
                        return measured.update(0, world);
                    },
                    update: (dt, world) => {
                        return original.update(dt, world);
                    },
                    destroy: (world) => {
                        return original.destroy?.(world);
                    },
                };
            } else {
                entry.system = wrap(original);
            }

            profile.restore.push(() => {
                entry.system = original;
            });
        }
    }

    /** Возвращает исходные системы после отключения наблюдения. */
    private restoreExecutions(profile: ExecutionProfile): void {
        for (const restore of profile.restore) {
            restore();
        }

        profile.restore.length = 0;
        profile.observers.clear();
        executionProfiles?.delete(this);
    }

    private readonly running = new Set<Phase>();

    private started = false;

    private initialized = false;

    private disposed = false;

    private sequence = 0;

    private lifecycleDepth = 0;

    constructor(private readonly world: World) {
        // No additional action is required.
    }

    get isExecuting(): boolean {
        return this.running.size > 0 || this.lifecycleDepth > 0;
    }

    addUpdate(system: SystemInput, order = 0, metadata?: SystemMetadata): this {
        return this.add('update', system, order, metadata);
    }

    addFixed(system: SystemInput, order = 0, metadata?: SystemMetadata): this {
        return this.add('fixed', system, order, metadata);
    }

    addLate(system: SystemInput, order = 0, metadata?: SystemMetadata): this {
        return this.add('late', system, order, metadata);
    }

    addRender(system: SystemInput, order = 0, metadata?: SystemMetadata): this {
        return this.add('render', system, order, metadata);
    }

    addCallOnce(
        system: CallOnceSystem | ((world: World) => void),
        order = 0,
        metadata?: SystemMetadata,
    ): this {
        const lifecycle = typeof system === 'function' ? { init: system } : system;

        return this.add(
            'once',
            {
                init: (world) => {
                    return lifecycle.init(world);
                },
                update: () => {
                    // No additional action is required.
                },
                destroy: (world) => {
                    return lifecycle.destroy?.(world);
                },
            },
            order,
            metadata ?? this.metadataOf(system),
        );
    }

    addRateLimitedUpdate(
        hz: number,
        system: SystemInput,
        order = 0,
        metadata?: SystemMetadata,
    ): this {
        if (!Number.isFinite(hz)) {
            throw new Error('System frequency must be finite');
        }

        let inner = this.normalize(system);
        const interval = hz > 0 ? 1 / hz : 0;
        let accumulator = 0;

        return this.add(
            'update',
            {
                init: (world) => {
                    return inner.init?.(world);
                },
                update: (dt, world) => {
                    if (dt <= 0) {
                        return;
                    }

                    accumulator += dt;

                    if (accumulator < interval) {
                        return;
                    }

                    const elapsed = accumulator;

                    accumulator = 0;
                    inner.update(elapsed, world);
                },
                destroy: (world) => {
                    return inner.destroy?.(world);
                },
            },
            order,
            metadata ?? this.metadataOf(system),
            (wrap) => {
                const original = inner;

                inner = wrap(original);

                return () => {
                    inner = original;
                };
            },
        );
    }

    addEventReceiver<T>(
        def: EventDef<T>,
        handler: EventHandler<NoInfer<T>> | EventSystem<NoInfer<T>>,
        order = 0,
        metadata?: SystemMetadata,
    ): this {
        let receiver: EventReceiver<T> | undefined;
        let inner: EventSystem<T> =
            typeof handler === 'function' ? { handle: handler } : handler;

        return this.add(
            'update',
            {
                init: (world) => {
                    receiver = world.registerEventReceiver(def);
                    inner.init?.(world);
                },
                update: (_dt, world) => {
                    receiver?.forEach((event) => {
                        return inner.handle(event.value, world);
                    });
                },
                destroy: (world) => {
                    try {
                        inner.destroy?.(world);
                    } finally {
                        receiver?.dispose();
                        receiver = undefined;
                    }
                },
            },
            order,
            metadata ?? this.metadataOf(handler),
            (wrap) => {
                const original = inner;
                const measured = wrap({
                    update: (value, world) => {
                        return original.handle(value as T, world);
                    },
                });

                inner = {
                    handle: (value, world) => {
                        return measured.update(value as number, world);
                    },
                    init: (world) => {
                        return original.init?.(world);
                    },
                    destroy: (world) => {
                        return original.destroy?.(world);
                    },
                };

                return () => {
                    inner = original;
                };
            },
        );
    }

    initialize(): void {
        this.assertOpen();

        if (this.started) {
            throw new Error('Системы уже инициализировались');
        }

        this.started = true;
        this.entries.sort((a, b) => {
            return a.order - b.order || a.sequence - b.sequence;
        });

        try {
            for (const entry of this.entries) {
                entry.attempted = true;
                this.lifecycleDepth++;

                try {
                    entry.system.init?.(this.world);
                } finally {
                    this.lifecycleDepth--;
                }

                if (this.disposed) {
                    throw new Error('Реестр закрыт во время Init');
                }
            }

            this.initialized = true;
        } catch (error) {
            try {
                this.dispose();
            } catch (cleanup) {
                throw new AggregateError(
                    [error, cleanup],
                    'Ошибка Init и освобождения систем',
                );
            }

            throw error;
        }
    }

    update(dt: number): void {
        this.run('update', dt);
    }

    fixed(dt: number): void {
        this.run('fixed', dt);
    }

    late(dt: number): void {
        this.run('late', dt);
    }

    render(dt: number): void {
        this.run('render', dt);
    }

    dispose(): void {
        if (this.disposed) {
            return;
        }

        this.disposed = true;
        this.initialized = false;
        const errors: unknown[] = [];

        for (let i = this.entries.length - 1; i >= 0; i--) {
            const entry = this.entries[i];

            if (!entry || !entry.attempted || entry.destroyed) {
                continue;
            }

            entry.destroyed = true;
            this.lifecycleDepth++;

            try {
                entry.system.destroy?.(this.world);
            } catch (error) {
                errors.push(error);
            } finally {
                this.lifecycleDepth--;
            }
        }

        const profile = executionProfiles?.get(this);

        if (profile) {
            this.restoreExecutions(profile);
        }

        this.entries.length = 0;

        if (errors.length) {
            throw new AggregateError(errors, 'Ошибки освобождения систем');
        }
    }

    private metadataOf(system: object): SystemMetadata | undefined {
        const explicit = getSystemMetadata(system);

        if (explicit) {
            return explicit;
        }

        if (typeof system === 'function') {
            return undefined;
        }

        const details = system as SystemMetadata;

        return details.name === undefined && details.description === undefined
            ? undefined
            : details;
    }

    private add(
        phase: Phase,
        system: SystemInput,
        order: number,
        metadata?: SystemMetadata,
        instrument?: SystemInstrumenter,
    ): this {
        this.assertOpen();

        if (this.started) {
            throw new Error('Системы регистрируются до Initialize');
        }

        if (!Number.isFinite(order)) {
            throw new Error('Порядок системы должен быть конечным');
        }

        const sequence = this.sequence++;
        const details = metadata ?? this.metadataOf(system);
        const entry: SystemEntry = {
            phase,
            order,
            sequence,
            system: this.normalize(system),
            attempted: false,
            destroyed: false,
        };

        if (details) {
            (entryMetadata ??= new WeakMap()).set(entry, details);
        }

        if (instrument) {
            (entryInstrumenters ??= new WeakMap()).set(entry, instrument);
        }

        this.entries.push(entry);

        const profile = executionProfiles?.get(this);

        if (profile) {
            this.instrumentEntry(entry, profile);
        }

        return this;
    }

    private normalize(system: SystemInput): System {
        if (typeof system === 'function') {
            return { update: system };
        }

        if (systemRunnerFactory in system) {
            return system[systemRunnerFactory]();
        }

        return system;
    }

    private run(phase: Phase, dt: number): void {
        this.assertOpen();

        if (!this.initialized) {
            throw new Error('Системы ещё не инициализированы');
        }

        if (!Number.isFinite(dt) || dt < 0) {
            throw new Error('dt должен быть конечным и неотрицательным');
        }

        if (this.running.has(phase)) {
            throw new Error('Повторный запуск той же группы систем');
        }

        this.running.add(phase);

        try {
            for (const entry of this.entries) {
                if (this.disposed) {
                    break;
                }

                if (entry.phase === phase) {
                    entry.system.update(dt, this.world);
                }
            }
        } finally {
            this.running.delete(phase);
        }
    }

    private assertOpen(): void {
        if (this.disposed) {
            throw new Error('Реестр систем закрыт');
        }
    }
}
