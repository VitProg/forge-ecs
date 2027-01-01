import type { World } from '../world.js';

/** Необязательные сведения о системе для диагностического каталога. */
export interface SystemMetadata {
    readonly name?: string;
    readonly description?: string;
}

/** A system receives explicit world and dt arguments. */
export interface System extends SystemMetadata {
    init?(world: World): void;
    update(dt: number, world: World): void;
    destroy?(world: World): void;
}

/** A short system can be declared as a function without lifecycle wrappers. */
export type SystemFunction = (dt: number, world: World) => void;

/** A system descriptor owns no mutable per-world state. */
export interface SystemDefinition<Context extends object> extends SystemMetadata {
    readonly createContext: (ecs: World) => Context;
    readonly init?: (context: Context, ecs: World) => void;
    readonly update: (context: Context, dt: number, ecs: World) => void;
    readonly destroy?: (context: Context, ecs: World) => void;
}

/** Internal identity key for stateful system factories. */
export const systemRunnerFactory: unique symbol = Symbol('system.runnerFactory');

/** Opaque descriptor returned by createSystem for isolated registration contexts. */
export interface SystemFactory {
    readonly [systemRunnerFactory]: () => System;
}

export type SystemInput = System | SystemFunction | SystemFactory;

/** One-time work runs during Init and is released during Dispose. */
export interface CallOnceSystem extends SystemMetadata {
    init(world: World): void;
    destroy?(world: World): void;
}

/** Handler payload type is determined by the event descriptor. */
export interface EventSystem<T> extends SystemMetadata {
    readonly handle: (value: T, world: World) => void;
    readonly init?: (world: World) => void;
    readonly destroy?: (world: World) => void;
}

export type EventHandler<T> = (value: T, world: World) => void;

/** Internal exact-object check shared by system and feature factories. */
export type ExactSystem<S, Contract> = S &
    Record<Exclude<keyof S, keyof Contract>, never>;

/** Группа выполнения системы. */
export type SystemPhase = 'update' | 'fixed' | 'late' | 'render' | 'once';

/** Стабильная в пределах регистрации запись системного каталога. */
export interface SystemRegistrationInfo extends SystemMetadata {
    readonly id: number;
    readonly phase: SystemPhase;
    readonly order: number;
    readonly sequence: number;
}

/** Результат фактического вызова системы. */
export interface SystemExecutionObservation {
    readonly system: SystemRegistrationInfo;
    readonly durationMs: number;
    readonly error?: unknown;
}
