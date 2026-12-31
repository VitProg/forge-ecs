import { event, resource } from './descriptors.js';
import type {
    Codec,
    CodecContext,
    DescriptorOptions,
    EventDef,
    ResourceDef,
} from './descriptors.js';

const takeBatch = Symbol('state.takeBatch');
const restoreData = Symbol('state.restoreData');

type SectionRecord = object;
type SectionName<Sections extends SectionRecord> = Extract<keyof Sections, string>;
type NumericKey<Data extends object> = {
    [Key in keyof Data]-?: Data[Key] extends number ? Key : never;
}[keyof Data];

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

/** Creates a typed, class-free state descriptor. */
export function state<
    Data extends object,
    const Sections extends SectionRecord = DefaultStateSections,
    Runtime = undefined,
    Actions extends object = Record<never, never>,
>(
    options: StateOptions<Data, Sections, Runtime, Actions>,
): StateDef<Data, Actions, Sections, Runtime> {
    if (typeof options.stableId !== 'string' || options.stableId.length === 0) {
        throw new Error('State requires a non-empty stableId');
    }

    const debug = {
        ...(options.name === undefined ? {} : { name: options.name }),
        ...(options.description === undefined
            ? {}
            : { description: options.description }),
    };
    const handleType = (
        value: StateHandle<Data, Actions, Sections>,
    ): StateHandle<Data, Actions, Sections> => {
        return value;
    };

    return Object.freeze({
        stableId: options.stableId,
        ...(options.name === undefined ? {} : { name: options.name }),
        ...(options.description === undefined
            ? {}
            : { description: options.description }),
        key: Symbol(options.name),
        changedEvent: event<StateChanged<Data, Actions, Sections>>(debug),
        resource: resource<StateHandle<Data, Actions, Sections>>(debug),
        type: handleType,
        options,
    }) as StateDef<Data, Actions, Sections, Runtime>;
}

interface StateNode {
    read(): object;

    hasChanges(): boolean;

    markAllDirty(): void;

    clearDirty(): void;

    dispose(): void;

    readonly debugVersion: number;

    readonly debugDirtyMask: number;

    [takeBatch](send: (dirty: number) => void, host: StateHost): PendingBatch | undefined;

    [restoreData](value: object): void;
}

interface StateEntry {
    readonly definition: StateDispatchObservation['definition'];
    readonly value: StateNode;

    readonly stableId: string;

    capture(): PendingBatch | undefined;

    save(context: CodecContext): unknown;

    prepare(value: unknown, context: CodecContext): () => void;

    dispose(): void;
}

/** Checks a 32-bit mask while allowing its unsigned representation. */
function mask32(value: number): number {
    if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
        throw new RangeError('Dirty mask must fit 32 bits');
    }

    return value >>> 0;
}

/** Validates named one-bit sections and computes the aggregate mask. */
function createSectionMasks(sections: SectionRecord): {
    readonly masks: ReadonlyMap<string, number>;
    readonly all: number;
} {
    const masks = new Map<string, number>();
    let all = 0;

    for (const [name, rawMask] of Object.entries(sections)) {
        const mask = mask32(rawMask);

        if (
            name.length === 0 ||
            mask === 0 ||
            (mask & (mask - 1)) !== 0 ||
            (all & mask) !== 0
        ) {
            throw new RangeError('Dirty sections must be unique one-bit masks');
        }

        masks.set(name, mask);
        all = (all | mask) >>> 0;
    }

    if (all === 0) {
        throw new RangeError('State requires at least one dirty section');
    }

    return { masks, all };
}

/** Converts typed section names to a validated mask. */
function sectionMask<Sections extends SectionRecord>(
    names: readonly SectionName<Sections>[] | undefined,
    masks: ReadonlyMap<string, number>,
    all: number,
): number {
    if (names === undefined) {
        return all;
    }

    if (names.length === 0) {
        throw new RangeError('At least one dirty section is required');
    }

    let result = 0;

    for (const name of names) {
        const mask = masks.get(name);

        if (mask === undefined) {
            throw new RangeError('Unknown dirty section');
        }

        result = (result | mask) >>> 0;
    }

    return result;
}

/** Creates a closure-backed runtime handle; snapshot data is independent from runtime context. */
function createHandle<
    Data extends object,
    Actions extends object,
    Sections extends SectionRecord,
    Runtime,
>(
    descriptor: StateDef<Data, Actions, Sections, Runtime>,
): StateHandle<Data, Actions, Sections> & StateNode {
    const sections = descriptor.options.sections ?? ({ all: 1 } as unknown as Sections);
    const sectionInfo = createSectionMasks(sections);
    let data = descriptor.options.createData();
    let dirty = 0;
    let version = 0;
    let disposed = false;

    const mark = (mask: number): void => {
        if (mask === 0) {
            return;
        }

        dirty = (dirty | mask) >>> 0;
        version++;
    };

    const access: StateAccess<Data, Sections> = {
        read: () => {
            return data;
        },
        mutable: () => {
            return data;
        },
        patch: (value, names) => {
            const mask = sectionMask(names, sectionInfo.masks, sectionInfo.all);

            const entries = Object.entries(value);
            let changed = false;

            for (const [key, next] of entries) {
                if (!Object.hasOwn(data, key)) {
                    throw new TypeError('Unknown state data field');
                }

                const current = (data as Record<string, unknown>)[key];

                if (!Object.is(current, next)) {
                    changed = true;
                }
            }

            if (!changed) {
                return false;
            }

            Object.assign(data, value);
            mark(mask);

            return true;
        },
        set: (key, value, names) => {
            const mask = sectionMask(names, sectionInfo.masks, sectionInfo.all);

            if (Object.is(data[key], value)) {
                return false;
            }

            Object.assign(data, { [key]: value });
            mark(mask);

            return true;
        },
        setApprox: (key, value, epsilon = 0.0001, names) => {
            if (!Number.isFinite(epsilon) || epsilon < 0) {
                throw new RangeError('Invalid epsilon');
            }

            const previous = data[key];

            if (
                typeof previous !== 'number' ||
                typeof value !== 'number' ||
                !Number.isFinite(previous) ||
                !Number.isFinite(value)
            ) {
                throw new TypeError('Approx setter requires finite numbers');
            }

            const mask = sectionMask(names, sectionInfo.masks, sectionInfo.all);

            if (Math.abs(previous - value) <= epsilon) {
                return false;
            }

            Object.assign(data, { [key]: value });
            mark(mask);

            return true;
        },
        markChanged: (...names) => {
            mark(sectionMask(names, sectionInfo.masks, sectionInfo.all));
        },
        markAllDirty: () => {
            mark(sectionInfo.all);
        },
        clearDirty: () => {
            dirty = 0;
        },
    };

    const runtime = descriptor.options.createContext
        ? descriptor.options.createContext(access)
        : (undefined as Runtime);
    const context: StateContext<Data, Sections, Runtime> = {
        ...access,
        runtime,
    };
    let actions: Actions;

    try {
        actions = descriptor.options.actions
            ? descriptor.options.actions(context)
            : ({} as Actions);
    } catch (error) {
        try {
            descriptor.options.dispose?.(context);
        } catch (disposeError) {
            throw new AggregateError(
                [error, disposeError],
                'State registration cleanup failed',
            );
        }

        throw error;
    }

    const handle = {
        actions,
        read: access.read,
        mutable: access.mutable,
        patch: access.patch,
        set: access.set,
        setApprox: access.setApprox,
        markChanged: access.markChanged,
        markAllDirty: access.markAllDirty,
        clearDirty: access.clearDirty,
        get debugVersion() {
            return version;
        },
        get debugDirtyMask() {
            return dirty;
        },
        hasChanges: () => {
            return dirty !== 0;
        },
        dispose: () => {
            if (disposed) {
                return;
            }

            disposed = true;
            descriptor.options.dispose?.(context);
        },
        [takeBatch]: (
            send: (mask: number) => void,
            host: StateHost,
        ): PendingBatch | undefined => {
            if (dirty === 0) {
                return undefined;
            }

            const capturedMask = dirty;

            dirty = 0;
            let detailed: DetailedChangeBatch | undefined;

            try {
                detailed = descriptor.options.captureDetailedChanges?.(context);
            } catch (error) {
                dirty = (dirty | capturedMask) >>> 0;

                throw error;
            }

            return {
                send: () => {
                    if (detailed) {
                        detailed.send(host);
                    } else {
                        send(capturedMask);
                    }
                },
                commit: () => {
                    detailed?.clear();
                },
                rollback: () => {
                    dirty = (dirty | capturedMask) >>> 0;
                    detailed?.restore();
                },
            };
        },
        [restoreData]: (next: object) => {
            const detailed = descriptor.options.captureDetailedChanges?.(context);

            detailed?.clear();
            data = next as Data;
            dirty = 0;
            descriptor.options.onRestored?.(context);
            mark(sectionInfo.all);
        },
    };

    return handle;
}

/** Default JSON supports only flat records of known primitive fields. */
function flatRecord(value: unknown, template: object): object {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new TypeError('State data must be a record');
    }

    const source = value as Record<string, unknown>;
    const shape = template as Record<string, unknown>;
    const keys = Object.keys(shape);

    if (Object.keys(source).length !== keys.length) {
        throw new TypeError('State fields mismatch');
    }

    const result: Record<string, unknown> = {};

    for (const key of keys) {
        if (!Object.hasOwn(source, key)) {
            throw new TypeError('State field missing');
        }

        const item = source[key];
        const initial = shape[key];

        if (
            initial !== null &&
            !['string', 'number', 'boolean'].includes(typeof initial)
        ) {
            throw new TypeError('Complex state data requires an explicit codec');
        }

        if (
            (initial === null && item !== null) ||
            (initial !== null && typeof item !== typeof initial)
        ) {
            throw new TypeError('State field type mismatch');
        }

        if (typeof item === 'number' && !Number.isFinite(item)) {
            throw new TypeError('Invalid state number');
        }

        Object.defineProperty(result, key, {
            value: item,
            writable: true,
            enumerable: true,
            configurable: true,
        });
    }

    return result;
}

/** State registry, library dirty barrier, and logical snapshot. */
export class CoreState {
    private readonly nodes = new Map<symbol, StateEntry>();

    private readonly observers = new Set<(entry: StateDispatchObservation) => void>();

    private notifying = false;

    /** Подключает наблюдение за фактическими пакетами dispatch. */
    observeDispatch(observer: (entry: StateDispatchObservation) => void): () => void {
        this.assertOpen();

        if (typeof observer !== 'function') {
            throw new TypeError('Expected a state observer');
        }

        const subscription = (entry: StateDispatchObservation): void => {
            return observer(entry);
        };

        this.observers.add(subscription);

        return () => {
            this.observers.delete(subscription);
        };
    }

    /** Ошибки диагностических обработчиков не прерывают dispatch. */
    private notify(entry: StateDispatchObservation): void {
        if (this.notifying) {
            return;
        }

        this.notifying = true;

        try {
            for (const observer of [...this.observers]) {
                try {
                    observer(entry);
                } catch {
                    /* Диагностика изолирована. */
                }
            }
        } finally {
            this.notifying = false;
        }
    }

    private disposed = false;

    private dispatching = false;

    /** World safe-point guard prohibits load/dispose inside state callbacks. */
    get isDispatching(): boolean {
        return this.dispatching;
    }

    /** Host remains owner of event channels and the shared resource table. */
    constructor(private readonly host: StateHost) {
        // No additional action is required.
    }

    /** Registers state and a non-owning alias of the same handle in resources. */
    register<
        Data extends object,
        Actions extends object,
        Sections extends SectionRecord,
        Runtime,
    >(
        descriptor: StateDef<Data, Actions, Sections, Runtime>,
    ): StateHandle<Data, Actions, Sections> {
        this.assertOpen();

        if (this.dispatching) {
            throw new Error('Cannot register state during dispatch');
        }

        if (this.nodes.has(descriptor.key)) {
            throw new Error('State already registered');
        }

        if (
            [...this.nodes.values()].some((entry) => {
                return entry.stableId === descriptor.stableId;
            })
        ) {
            throw new Error('Duplicate state stableId');
        }

        const value = createHandle(descriptor);
        const node = value as StateHandle<Data, Actions, Sections> & StateNode;
        const entry: StateEntry = {
            value: node,
            definition: descriptor,
            stableId: descriptor.stableId,
            capture: () => {
                return node[takeBatch]((dirty) => {
                    this.host.sendEvent(descriptor.changedEvent, {
                        state: value,
                        dirty,
                    });
                }, this.host);
            },
            save: (context) => {
                return descriptor.options.codec
                    ? descriptor.options.codec.write(value.mutable(), context)
                    : flatRecord(value.read(), value.read());
            },
            prepare: (raw, context) => {
                const data = descriptor.options.codec
                    ? descriptor.options.codec.read(raw, context)
                    : flatRecord(raw, value.read());

                if (typeof data !== 'object' || data === null || Array.isArray(data)) {
                    throw new TypeError('State codec must return an object');
                }

                return () => {
                    node[restoreData](data);
                };
            },
            dispose: () => {
                const errors: unknown[] = [];

                try {
                    this.host.deleteResource(descriptor.resource);
                } catch (error) {
                    errors.push(error);
                }

                try {
                    node.dispose();
                } catch (error) {
                    errors.push(error);
                }

                if (errors.length > 0) {
                    throw new AggregateError(errors, 'State dispose failed');
                }
            },
        };

        try {
            this.host.setResource(descriptor.resource, value, false);
        } catch (error) {
            node.dispose();

            throw error;
        }

        this.nodes.set(descriptor.key, entry);

        return value;
    }

    /** Возвращает определения зарегистрированных состояний на момент вызова. */
    getDefinitions(): readonly StateDef<any, any, any, any>[] {
        return Array.from(this.nodes.values(), (entry) => {
            return entry.definition;
        });
    }

    /** Returns the handle for a specific descriptor without a user cast. */
    get<
        Data extends object,
        Actions extends object,
        Sections extends SectionRecord,
        Runtime,
    >(
        descriptor: StateDef<Data, Actions, Sections, Runtime>,
    ): StateHandle<Data, Actions, Sections> {
        const value = this.tryGet(descriptor);

        if (value === undefined) {
            throw new Error('State is not registered');
        }

        return value;
    }

    /** State absence is explicit in the result type. */
    tryGet<
        Data extends object,
        Actions extends object,
        Sections extends SectionRecord,
        Runtime,
    >(
        descriptor: StateDef<Data, Actions, Sections, Runtime>,
    ): StateHandle<Data, Actions, Sections> | undefined {
        this.assertOpen();

        return this.nodes.get(descriptor.key)?.value as
            StateHandle<Data, Actions, Sections> | undefined;
    }

    /** Marks all states for the next dispatch. */
    markAllDirty(): void {
        this.assertOpen();

        for (const entry of this.nodes.values()) {
            entry.value.markAllDirty();
        }
    }

    /** Checks for pending changes across the state layer. */
    hasChanges(): boolean {
        this.assertOpen();

        for (const entry of this.nodes.values()) {
            if (entry.value.hasChanges()) {
                return true;
            }
        }

        return false;
    }

    /**
     * First detaches all batches, then sends them so new changes go to the next barrier. On
     * error, unfinished batches are returned; retrying may produce duplicates.
     */
    dispatch(): void {
        this.assertOpen();

        if (this.dispatching) {
            throw new Error('Recursive state dispatch is not supported');
        }

        this.dispatching = true;
        const batches: PendingBatch[] = [];
        let completed = 0;

        try {
            for (const entry of this.nodes.values()) {
                const observation =
                    this.observers.size === 0
                        ? undefined
                        : {
                              definition: entry.definition,
                              handle: entry.value as unknown as StateDispatchObservation['handle'],
                              dirty: entry.value.debugDirtyMask,
                              version: entry.value.debugVersion,
                          };
                const batch = entry.capture();

                if (batch) {
                    if (observation) {
                        batch.observation = observation;
                    }

                    batches.push(batch);
                }
            }

            for (const batch of batches) {
                if (batch.observation) {
                    this.notify({ ...batch.observation, stage: 'before-send' });
                }

                batch.send();
                batch.commit();
                completed++;

                if (batch.observation) {
                    this.notify({ ...batch.observation, stage: 'committed' });
                }
            }
        } catch (error) {
            const errors: unknown[] = [error];

            for (let index = completed; index < batches.length; index++) {
                try {
                    batches[index]?.rollback();
                } catch (rollbackError) {
                    errors.push(rollbackError);
                } finally {
                    const observation = batches[index]?.observation;

                    if (observation) {
                        this.notify({ ...observation, stage: 'rolledback', error });
                    }
                }
            }

            throw errors.length === 1
                ? error
                : new AggregateError(errors, 'State dispatch rollback failed');
        } finally {
            this.dispatching = false;
        }
    }

    /** Saves registered states; runtime context, events, and dirty state are not written. */
    save(context: CodecContext): unknown {
        this.assertOpen();

        if (this.dispatching) {
            throw new Error('Cannot save during state dispatch');
        }

        const records: { id: string; data: unknown }[] = [];

        for (const entry of this.nodes.values()) {
            records.push({ id: entry.stableId, data: entry.save(context) });
        }

        return records;
    }

    /** Validates the full snapshot before applying it to the existing handles. */
    prepareLoad(raw: unknown, context: CodecContext): () => void {
        this.assertOpen();

        if (this.dispatching) {
            throw new Error('Cannot load during state dispatch');
        }

        if (!Array.isArray(raw)) {
            throw new TypeError('Invalid state snapshot');
        }

        const entries = new Map<string, StateEntry>();

        for (const entry of this.nodes.values()) {
            entries.set(entry.stableId, entry);
        }

        const apply: (() => void)[] = [];
        const seen = new Set<string>();

        for (const record of raw as unknown[]) {
            if (
                typeof record !== 'object' ||
                record === null ||
                !('id' in record) ||
                !('data' in record) ||
                typeof record.id !== 'string'
            ) {
                throw new TypeError('Invalid state record');
            }

            const entry = entries.get(record.id);

            if (!entry || seen.has(record.id)) {
                throw new Error('Unknown or duplicate state schema');
            }

            seen.add(record.id);
            apply.push(entry.prepare(record.data, context));
        }

        if (seen.size !== entries.size) {
            throw new Error('State snapshot schemas mismatch');
        }

        let used = false;

        return () => {
            this.assertOpen();

            if (used || this.dispatching) {
                throw new Error('Prepared state load is no longer applicable');
            }

            used = true;

            for (const restore of apply) {
                restore();
            }
        };
    }

    /** Releases every state once; one cleanup error does not interrupt later cleanup. */
    dispose(): void {
        if (this.disposed) {
            return;
        }

        if (this.dispatching) {
            throw new Error('Cannot dispose during state dispatch');
        }

        this.disposed = true;
        this.observers.clear();
        const entries = [...this.nodes.values()];

        this.nodes.clear();
        const errors: unknown[] = [];

        for (const entry of entries) {
            try {
                entry.dispose();
            } catch (error) {
                errors.push(error);
            }
        }

        if (errors.length > 0) {
            throw new AggregateError(errors, 'State registry dispose failed');
        }
    }

    /** Prevents access to a closed registry. */
    private assertOpen(): void {
        if (this.disposed) {
            throw new Error('State registry is disposed');
        }
    }
}
