import type { EventDef } from '../descriptors.js';
import type { World } from '../world.js';
import { setSystemMetadata } from './system-metadata.js';
import {
    systemRunnerFactory,
    type CallOnceSystem,
    type EventHandler,
    type EventSystem,
    type ExactSystem,
    type System,
    type SystemDefinition,
    type SystemFactory,
    type SystemFunction,
    type SystemMetadata,
} from './system-types.js';

/** Creates a stateful descriptor whose context is isolated for every registration. */
export function createSystem<Context extends object, S extends SystemDefinition<Context>>(
    definition: ExactSystem<S, SystemDefinition<Context>>,
    metadata?: SystemMetadata,
): SystemFactory;

/** Checks a stateless lifecycle object while preserving its inferred methods. */
export function createSystem<S extends System>(
    system: ExactSystem<S, System>,
    metadata?: SystemMetadata,
): S;

/** Checks a stateless update function while preserving inferred arguments. */
export function createSystem(
    system: SystemFunction,
    metadata?: SystemMetadata,
): SystemFunction;

export function createSystem(
    system: System | SystemFunction | SystemDefinition<object>,
    metadata?: SystemMetadata,
): System | SystemFunction | SystemFactory {
    if (typeof system === 'function') {
        if (metadata) {
            setSystemMetadata(system, metadata);
        }

        return system;
    }

    if ('createContext' in system) {
        const definition = system;

        const factory = Object.freeze({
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

        const details = metadata ?? definition;

        if (details.name !== undefined || details.description !== undefined) {
            setSystemMetadata(factory, details);
        }

        return factory;
    }

    if (metadata) {
        setSystemMetadata(system, metadata);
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
