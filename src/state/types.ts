import type { Codec, DescriptorOptions, EventDef, ResourceDef } from '../descriptors.js';
import type { NumericKey, SectionName, SectionRecord } from './internal.js';

/** Minimal host state-layer; World implements this contract without a DI container. */
export interface StateHost {
    sendEvent<T>(descriptor: EventDef<T>, value: NoInfer<T>): void;

    setResource<T>(descriptor: ResourceDef<T>, value: NoInfer<T>, owned?: boolean): void;

    deleteResource<T>(descriptor: ResourceDef<T>): void;
}

/** Detached batch of detailed changes, separate from the next frame. */
export interface DetailedChangeBatch {
    /** Sends specialized events instead of a general ChangedEvent. */
    send(host: StateHost): void;

    /** Clears only this detached batch, not new node changes. */
    clear(): void;

    /** Returns detached changes when dispatch fails. */
    restore(): void;
}

interface PendingBatch {
    observation?: Omit<StateDispatchObservation, 'stage' | 'error'>;
    send(): void;

    commit(): void;

    rollback(): void;
}

/** Наблюдение за отделённым пакетом состояния на границе dispatch. */
export interface StateDispatchObservation {
    // Типы зарегистрированного состояния стираются в реестре.

    readonly definition: StateDef<any, any, any, any>;

    readonly handle: StateHandle<any, any, any>;
    readonly dirty: number;
    readonly version: number;
    readonly stage: 'before-send' | 'committed' | 'rolledback';
    readonly error?: unknown;
}

/** Read/write operations shared by action callbacks and runtime hooks. */
export interface StateAccess<Data extends object, Sections extends SectionRecord> {
    /** Returns the current data object. Snapshot restore may replace its identity. */
    read(): Readonly<Data>;

    /** Explicit mutable escape hatch; mark a dirty section after changing data. */
    mutable(): Data;

    /** Applies changed top-level fields and marks all sections unless selected explicitly. */
    patch(value: Partial<Data>, sections?: readonly SectionName<Sections>[]): boolean;

    /** Sets one field with Object.is no-op detection. */
    set<Key extends keyof Data>(
        key: Key,
        value: NoInfer<Data[Key]>,
        sections?: readonly SectionName<Sections>[],
    ): boolean;

    /** Sets a numeric field only when its difference exceeds epsilon. */
    setApprox<Key extends NumericKey<Data>>(
        key: Key,
        value: NoInfer<Data[Key]>,
        epsilon?: number,
        sections?: readonly SectionName<Sections>[],
    ): boolean;

    /** Marks named dirty sections. */
    markChanged(
        section: SectionName<Sections>,
        ...sections: readonly SectionName<Sections>[]
    ): void;

    /** Marks every declared dirty section. */
    markAllDirty(): void;

    /** Clears pending change marks. Detailed buffers are controlled by their own hooks. */
    clearDirty(): void;
}

/** Typed callback context with one per-world runtime object. */
export interface StateContext<
    Data extends object,
    Sections extends SectionRecord,
    Runtime,
> extends StateAccess<Data, Sections> {
    readonly runtime: Runtime;
}

/** Data factory and behavior definition for one state schema. */
export interface StateOptions<
    Data extends object,
    Sections extends SectionRecord,
    Runtime,
    Actions extends object,
> extends Omit<DescriptorOptions, 'stableId'> {
    readonly stableId: string;

    readonly createData: () => Data;

    readonly sections?: Sections & {
        readonly [Key in keyof Sections]: number;
    };

    readonly createContext?: (access: StateAccess<Data, Sections>) => Runtime;

    readonly actions?: (context: StateContext<Data, Sections, Runtime>) => Actions;

    readonly codec?: Codec<Data>;

    readonly captureDetailedChanges?: (
        context: StateContext<Data, Sections, Runtime>,
    ) => DetailedChangeBatch | undefined;

    readonly onRestored?: (context: StateContext<Data, Sections, Runtime>) => void;

    readonly dispose?: (context: StateContext<Data, Sections, Runtime>) => void;
}

/** Runtime state object returned by register and get. */
export interface StateHandle<
    Data extends object,
    Actions extends object,
    Sections extends SectionRecord,
> extends StateAccess<Data, Sections> {
    readonly actions: Actions;

    readonly debugVersion: number;

    readonly debugDirtyMask: number;

    hasChanges(): boolean;
}

/** State descriptor is the identity token for access, events, resources, and snapshots. */
export interface StateDef<
    Data extends object,
    Actions extends object,
    Sections extends SectionRecord,
    Runtime,
> extends Omit<DescriptorOptions, 'stableId'> {
    readonly stableId: string;

    readonly key: symbol;

    readonly type: (
        value: StateHandle<Data, Actions, Sections>,
    ) => StateHandle<Data, Actions, Sections>;

    readonly changedEvent: EventDef<StateChanged<Data, Actions, Sections>>;

    readonly resource: ResourceDef<StateHandle<Data, Actions, Sections>>;

    readonly options: StateOptions<Data, Sections, Runtime, Actions>;
}

/** Changed event payload retains the concrete handle and its section record type. */
export interface StateChanged<
    Data extends object,
    Actions extends object,
    Sections extends SectionRecord,
> {
    readonly state: StateHandle<Data, Actions, Sections>;

    readonly dirty: number;
}

/** Default states use one implicit dirty section. */
export interface DefaultStateSections {
    readonly all: 1;
}
