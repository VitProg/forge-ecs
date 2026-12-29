import type { EventDef } from './descriptors.js';
import type { EventReceiver } from './events.js';
import type { World } from './world.js';

/** A system receives explicit world and dt arguments. */
export interface System {
    init?(world: World): void;

    update(dt: number, world: World): void;

    destroy?(world: World): void;
}

/** A short system can be declared as a function without lifecycle wrappers. */
export type SystemFunction = (dt: number, world: World) => void;

/** A system descriptor owns no mutable per-world state. */
export interface SystemDefinition<Context extends object> {
    readonly createContext: (ecs: World) => Context;

    readonly init?: (context: Context, ecs: World) => void;

    readonly update: (context: Context, dt: number, ecs: World) => void;

    readonly destroy?: (context: Context, ecs: World) => void;
}

const systemRunnerFactory: unique symbol = Symbol('system.runnerFactory');

/** Opaque descriptor returned by createSystem for isolated registration contexts. */
export interface SystemFactory {
    readonly [systemRunnerFactory]: () => System;
}

export type SystemInput = System | SystemFunction | SystemFactory;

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

type ExactSystem<S, Contract> = S & Record<Exclude<keyof S, keyof Contract>, never>;

/** Creates a stateful descriptor whose context is isolated for every registration. */
export function createSystem<Context extends object, S extends SystemDefinition<Context>>(
    definition: ExactSystem<S, SystemDefinition<Context>>,
): SystemFactory;

/** Checks a stateless lifecycle object while preserving its inferred methods. */
export function createSystem<S extends System>(system: ExactSystem<S, System>): S;

/** Checks a stateless update function while preserving inferred arguments. */
export function createSystem(system: SystemFunction): SystemFunction;

export function createSystem(
    system: System | SystemFunction | SystemDefinition<object>,
): System | SystemFunction | SystemFactory {
    if (typeof system === 'function') {
        return system;
    }

    if ('createContext' in system) {
        const definition = system;

        return Object.freeze({
            [systemRunnerFactory]: (): System => {
                let context: object | undefined;
                let contextCreated = false;

                return {
                    init: (ecs) => {
                        context = definition.createContext(ecs);
                        contextCreated = true;
                        definition.init?.(context, ecs);
                    },
                    update: (dt, ecs) => {
                        if (!contextCreated || context === undefined) {
                            throw new Error('System context is not initialized');
                        }

                        definition.update(context, dt, ecs);
                    },
                    destroy: (ecs) => {
                        if (!contextCreated || context === undefined) {
                            return;
                        }

                        const activeContext = context;

                        context = undefined;
                        contextCreated = false;
                        definition.destroy?.(activeContext, ecs);
                    },
                };
            },
        });
    }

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

    get isExecuting(): boolean {
        return this.running.size > 0 || this.lifecycleDepth > 0;
    }

    addUpdate(system: SystemInput, order = 0): this {
        return this.add('update', system, order);
    }

    addFixed(system: SystemInput, order = 0): this {
        return this.add('fixed', system, order);
    }

    addLate(system: SystemInput, order = 0): this {
        return this.add('late', system, order);
    }

    addRender(system: SystemInput, order = 0): this {
        return this.add('render', system, order);
    }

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

    addRateLimitedUpdate(hz: number, system: SystemInput, order = 0): this {
        if (!Number.isFinite(hz)) {
            throw new Error('System frequency must be finite');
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

        this.entries.length = 0;

        if (errors.length) {
            throw new AggregateError(errors, 'Ошибки освобождения систем');
        }
    }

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

/** Hooks register globally ordered world setup passes. */
export interface FeatureDefinition {
    readonly registerTypes?: (ecs: World) => void;

    readonly registerState?: (ecs: World) => void;

    readonly registerServices?: (ecs: World) => void;

    readonly registerSystems?: (ecs: World) => void;
}

const featureIdentity: unique symbol = Symbol('feature.identity');

/** Opaque feature descriptor with identity local to each World registry. */
export interface FeatureDef extends FeatureDefinition {
    readonly [featureIdentity]: true;
}

export function createFeature<S extends FeatureDefinition>(
    definition: ExactSystem<S, FeatureDefinition>,
): FeatureDef {
    const feature: FeatureDefinition = { ...definition };

    Object.defineProperty(feature, featureIdentity, {
        value: true,
        enumerable: false,
    });

    return Object.freeze(feature) as FeatureDef;
}

/** Runs all feature passes before system initialization. */
export class FeatureRegistry {
    private readonly features: FeatureDef[] = [];

    private readonly identities = new Set<FeatureDef>();

    private started = false;

    private disposed = false;

    constructor(private readonly world: World) {
        // No additional action is required.
    }

    add(feature: FeatureDef): this {
        if (this.disposed || this.started) {
            throw new Error('Features регистрируются до Initialize');
        }

        if (this.identities.has(feature)) {
            throw new Error('Feature descriptor is already registered');
        }

        this.identities.add(feature);
        this.features.push(feature);

        return this;
    }

    initialize(): void {
        if (this.disposed || this.started) {
            throw new Error('Features уже инициализировались или закрыты');
        }

        this.started = true;

        for (const feature of this.features) {
            feature.registerTypes?.(this.world);
        }

        for (const feature of this.features) {
            feature.registerState?.(this.world);
        }

        for (const feature of this.features) {
            feature.registerServices?.(this.world);
        }

        for (const feature of this.features) {
            feature.registerSystems?.(this.world);
        }

        this.world.systems.initialize();
    }

    dispose(): void {
        if (this.disposed) {
            return;
        }

        this.disposed = true;
        this.features.length = 0;
        this.identities.clear();
    }
}
