import type { EventDef } from './descriptors.js';
import type { EventReceiver } from './events.js';
import type { World } from './world.js';

/** The system receives an explicit world and dt; there is no singleton or hidden game clock. */
export interface System {
    init?(world: World): void;

    update(dt: number, world: World): void;

    destroy?(world: World): void;
}

/** A short system can be declared as a function without lifecycle wrappers. */
export type SystemInput = System | ((dt: number, world: World) => void);

/** One-time work runs during Init and is released during Dispose. */
export interface CallOnceSystem {
    init(world: World): void;

    destroy?(world: World): void;
}

/** Handler payload type is determined by the event descriptor. */
export interface EventSystem<T> {
    readonly handle: (value: T, world: World) => void;

    readonly init?: (world: World) => void;

    readonly destroy?: (world: World) => void;
}

export type EventHandler<T> = (value: T, world: World) => void;

/** Prevents a typo in a lifecycle method from becoming an unused field. */
type ExactSystem<S, Contract> = S & Record<Exclude<keyof S, keyof Contract>, never>;

/** Types a standalone function or lifecycle object at declaration while preserving the original reference. */
export function createSystem<S extends System>(system: ExactSystem<S, System>): S;

export function createSystem(
    system: (dt: number, world: World) => void,
): (dt: number, world: World) => void;

export function createSystem(system: SystemInput): SystemInput {
    return system;
}

/** Types a one-shot system; required Init and the declared Destroy are preserved in the result. */
export function createCallOnceSystem<S extends CallOnceSystem>(
    system: ExactSystem<S, CallOnceSystem>,
): S;

export function createCallOnceSystem(
    system: (world: World) => void,
): (world: World) => void;

export function createCallOnceSystem(
    system: CallOnceSystem | ((world: World) => void),
): CallOnceSystem | ((world: World) => void) {
    return system;
}

/** Infers payload from the event descriptor and checks the handler when the system is declared. */
export function createEventSystem<T, S extends EventSystem<NoInfer<T>>>(
    def: EventDef<T>,
    system: ExactSystem<S, EventSystem<NoInfer<T>>>,
): S;

export function createEventSystem<T>(
    def: EventDef<T>,
    system: EventHandler<NoInfer<T>>,
): EventHandler<T>;

export function createEventSystem<T>(
    _def: EventDef<T>,
    system: EventSystem<T> | EventHandler<T>,
): EventSystem<T> | EventHandler<T> {
    return system;
}

type Phase = 'update' | 'fixed' | 'late' | 'render' | 'once';

/** Internal record stores the unified lifecycle wrapper and stable order. */
interface SystemEntry {
    readonly phase: Phase;

    readonly order: number;

    readonly sequence: number;

    readonly system: System;

    attempted: boolean;

    destroyed: boolean;
}

/** System groups use numeric order, then registration order. */
export class SystemRegistry {
    private readonly entries: SystemEntry[] = [];

    private readonly running = new Set<Phase>();

    private started = false;

    private initialized = false;

    private disposed = false;

    private sequence = 0;

    private lifecycleDepth = 0;

    constructor(private readonly world: World) {
        // No additional action is required.
    }

    /** Allows World to reject reset/load/dispose inside Init, Update, or Destroy callbacks. */
    get isExecuting(): boolean {
        return this.running.size > 0 || this.lifecycleDepth > 0;
    }

    /** Adds a regular frame system before Initialize. */
    addUpdate(system: SystemInput, order = 0): this {
        return this.add('update', system, order);
    }

    /** Adds a system for the host's explicit physics step. */
    addFixed(system: SystemInput, order = 0): this {
        return this.add('fixed', system, order);
    }

    /** Adds a system for the late frame step. */
    addLate(system: SystemInput, order = 0): this {
        return this.add('late', system, order);
    }

    /** Adds a render stage without depending on a graphics library. */
    addRender(system: SystemInput, order = 0): this {
        return this.add('render', system, order);
    }

    /** Runs one-time work only when systems are initialized. */
    addCallOnce(system: CallOnceSystem | ((world: World) => void), order = 0): this {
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
        );
    }

    /** Accumulates elapsed time and passes it in one call, without a catch-up loop. */
    addRateLimitedUpdate(hz: number, system: SystemInput, order = 0): this {
        if (!Number.isFinite(hz)) {
            throw new Error('Частота системы должна быть конечной');
        }

        const inner = this.normalize(system);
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
        );
    }

    /** Creates a receiver during Init and guarantees its closure even if Destroy fails. */
    addEventReceiver<T>(
        def: EventDef<T>,
        handler: EventHandler<NoInfer<T>> | EventSystem<NoInfer<T>>,
        order = 0,
    ): this {
        let receiver: EventReceiver<T> | undefined;
        const inner: EventSystem<T> =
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
        );
    }

    /** Initializes in common stable order and closes started systems on failure. */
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

    /** Runs the Update group; the state barrier is managed by World. */
    update(dt: number): void {
        this.run('update', dt);
    }

    /** Runs a fixed step without trying to synchronize with the host clock. */
    fixed(dt: number): void {
        this.run('fixed', dt);
    }

    /** Runs the late group; the state barrier is managed by World. */
    late(dt: number): void {
        this.run('late', dt);
    }

    /** Runs the render group. */
    render(dt: number): void {
        this.run('render', dt);
    }

    /** Closes all started systems in reverse order, collecting cleanup errors. */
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

        this.entries.length = 0;

        if (errors.length) {
            throw new AggregateError(errors, 'Ошибки освобождения систем');
        }
    }

    /** Prohibits registration after startup and non-numeric order values. */
    private add(phase: Phase, system: SystemInput, order: number): this {
        this.assertOpen();

        if (this.started) {
            throw new Error('Системы регистрируются до Initialize');
        }

        if (!Number.isFinite(order)) {
            throw new Error('Порядок системы должен быть конечным');
        }

        this.entries.push({
            phase,
            order,
            sequence: this.sequence++,
            system: this.normalize(system),
            attempted: false,
            destroyed: false,
        });

        return this;
    }

    /** Adapts a short function to the unified internal contract without any or casts. */
    private normalize(system: SystemInput): System {
        return typeof system === 'function' ? { update: system } : system;
    }

    /** A pass has a fixed composition; nested execution of the same stage is prohibited. */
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

    /** All operations after Dispose fail explicitly. */
    private assertOpen(): void {
        if (this.disposed) {
            throw new Error('Реестр систем закрыт');
        }
    }
}

/** Base feature: the class type is the default ID; string links are unnecessary. */
export abstract class FeatureBase {
    readonly id: object = this.constructor;

    /** Registers descriptors before creating state/services. */
    registerTypes(_world: World): void {
        // No additional action is required.
    }

    /** Creates state and automatically linked event descriptors. */
    registerState(_world: World): void {
        // No additional action is required.
    }

    /** Creates services after registering state for all features. */
    registerServices(_world: World): void {
        // No additional action is required.
    }

    /** Adds systems after all services are prepared. */
    registerSystems(_world: World): void {
        // No additional action is required.
    }
}

/** Runs bootstrap passes for all features before system Init. */
export class FeatureRegistry {
    private readonly features: FeatureBase[] = [];

    private readonly ids = new Set<object>();

    private started = false;

    private disposed = false;

    constructor(private readonly world: World) {
        // No additional action is required.
    }

    /** A feature class is registered once; its ID can be overridden with a token if needed. */
    add(feature: FeatureBase): this {
        if (this.disposed || this.started) {
            throw new Error('Features регистрируются до Initialize');
        }

        if (this.ids.has(feature.id)) {
            throw new Error('Feature уже зарегистрирована');
        }

        this.ids.add(feature.id);
        this.features.push(feature);

        return this;
    }

    /** Types for all features are registered first, followed by state, services, systems, and system Init. */
    initialize(): void {
        if (this.disposed || this.started) {
            throw new Error('Features уже инициализировались или закрыты');
        }

        this.started = true;

        for (const feature of this.features) {
            feature.registerTypes(this.world);
        }

        for (const feature of this.features) {
            feature.registerState(this.world);
        }

        for (const feature of this.features) {
            feature.registerServices(this.world);
        }

        for (const feature of this.features) {
            feature.registerSystems(this.world);
        }

        this.world.systems.initialize();
    }

    /** Releases the registry; state/service/system lifecycle is closed by World.Dispose. */
    dispose(): void {
        if (this.disposed) {
            return;
        }

        this.disposed = true;
        this.features.length = 0;
        this.ids.clear();
    }
}
