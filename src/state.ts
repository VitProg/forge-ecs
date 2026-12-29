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
    send(): void;

    commit(): void;

    rollback(): void;
}

/** Shared node interface; internal symbol methods are not a mutable consumer API. */
export interface StateNode {
    read(): object;

    hasChanges(): boolean;

    markChanged(sections: number): void;

    markAllDirty(): void;

    clearDirty(): void;

    dispose(): void;

    readonly debugVersion: number;

    readonly debugDirtyMask: number;

    [takeBatch](send: (dirty: number) => void, host: StateHost): PendingBatch | undefined;

    [restoreData](value: object): void;
}

type NumericKey<T> = { [K in keyof T]-?: T[K] extends number ? K : never }[keyof T];

/** Checks a 32-bit mask while allowing the signed representation of the high bit from C#. */
function mask32(value: number): number {
    if (!Number.isInteger(value) || value < -0x80000000 || value > 0xffffffff) {
        throw new RangeError('Dirty mask must fit 32 bits');
    }

    return value >>> 0;
}

/** Typed data, explicit setters, and accumulated dirty sections without Proxy or codegen. */
export abstract class StateBase<
    Dirty extends number,
    Data extends object,
> implements StateNode {
    private data: Data;

    private dirty = 0;

    private version = 0;

    private readonly all: number;

    /** Each descriptor factory must create a separate state instance. */
    protected constructor(data: Data, all: Dirty) {
        this.data = data;
        this.all = mask32(all);
    }

    /** Shallow readonly view; nested collections are not frozen. */
    read(): Readonly<Data> {
        return this.data;
    }

    /** Explicit mutable escape hatch; MarkChanged is required after changes. */
    mutable(): Data {
        return this.data;
    }

    /** Number of change marks, not reset together with dirty state. */
    get debugVersion(): number {
        return this.version;
    }

    /** Current dirty sections in unsigned representation. */
    get debugDirtyMask(): number {
        return this.dirty;
    }

    /** Whether there are changes for the next library barrier. */
    hasChanges(): boolean {
        return this.dirty !== 0;
    }

    /** Resets pending dirty state; detailed data is managed by its own batch hook. */
    clearDirty(): void {
        this.dirty = 0;
    }

    /** Marks all declared sections. */
    markAllDirty(): void {
        this.mark(this.all);
    }

    /** Marks sections and rejects bits outside All. */
    markChanged(sections: Dirty): void {
        this.mark(this.check(sections));
    }

    /** Releases user runtime data; called once by CoreState. */
    dispose(): void {
        // No additional action is required.
    }

    /** Changes a field only when it differs; name and value are linked by the Data type. */
    protected setField<K extends keyof Data>(
        key: K,
        value: NoInfer<Data[K]>,
        sections: Dirty,
    ): boolean {
        const mask = this.check(sections);

        if (Object.is(this.data[key], value)) {
            return false;
        }

        this.data[key] = value;
        this.mark(mask);

        return true;
    }

    /** Numeric setter with epsilon; does not accept string/boolean fields. */
    protected setFieldApprox<K extends NumericKey<Data>>(
        key: K,
        value: NoInfer<Data[K]>,
        sections: Dirty,
        epsilon = 0.0001,
    ): boolean {
        if (!Number.isFinite(epsilon) || epsilon < 0) {
            throw new RangeError('Invalid epsilon');
        }

        const previous = this.data[key];

        if (
            typeof previous !== 'number' ||
            typeof value !== 'number' ||
            !Number.isFinite(value)
        ) {
            throw new TypeError('Approx setter requires finite numbers');
        }

        const mask = this.check(sections);

        if (Math.abs(previous - value) <= epsilon) {
            return false;
        }

        this.data[key] = value;
        this.mark(mask);

        return true;
    }

    /**
     * An override must DETACH current detailed data from new accumulations. Clear clears only
     * the detached batch; Restore merges it back on error. Having a batch replaces the general
     * ChangedEvent instead of duplicating it.
     */
    protected captureDetailedChanges(): DetailedChangeBatch | undefined {
        return undefined;
    }

    /** After load, derived caches can be restored and a detailed full refresh prepared. */
    protected onRestored(): void {
        // No additional action is required.
    }

    /** Takes the current mask before callbacks; new MarkChanged calls remain for the next batch. */
    [takeBatch](
        send: (dirty: number) => void,
        host: StateHost,
    ): PendingBatch | undefined {
        if (this.dirty === 0) {
            return undefined;
        }

        const dirty = this.dirty;

        this.dirty = 0;

        let detailed: DetailedChangeBatch | undefined;

        try {
            detailed = this.captureDetailedChanges();
        } catch (error) {
            this.dirty = (this.dirty | dirty) >>> 0;

            throw error;
        }

        return {
            send: () => {
                if (detailed) {
                    detailed.send(host);
                } else {
                    send(dirty);
                }
            },
            commit: () => {
                detailed?.clear();
            },
            rollback: () => {
                this.dirty = (this.dirty | dirty) >>> 0;
                detailed?.restore();
            },
        };
    }

    /** Codec has already validated the object; restores data while preserving state-node identity. */
    [restoreData](value: object): void {
        // Old address changes must not survive loading a different world state.
        const detailed = this.captureDetailedChanges();

        detailed?.clear();
        this.data = value as Data;
        this.dirty = 0;
        this.onRestored();
        this.markAllDirty();
    }

    /** Checks sections against the All mask before mutating data. */
    private check(sections: number): number {
        const mask = mask32(sections);

        if ((mask & ~this.all) >>> 0 !== 0) {
            throw new RangeError('Dirty section is outside All');
        }

        return mask;
    }

    /** Shared mask record and monotonic debug counter. */
    private mark(mask: number): void {
        if (mask === 0) {
            return;
        }

        this.dirty = (this.dirty | mask) >>> 0;
        this.version++;
    }
}

/** Payload of the automatically created changed event preserves the concrete node type. */
export interface StateChanged<S extends StateNode> {
    readonly state: S;

    readonly dirty: Parameters<S['markChanged']>[0];
}
/** Save codec reads typed data; complex fields require explicit validation and restoration. */
export interface StateOptions<S extends StateNode> extends Omit<
    DescriptorOptions,
    'stableId'
> {
    readonly stableId: string;

    readonly codec?: Codec<ReturnType<S['read']>>;

    readonly onDelete?: (state: S) => void;
}
/** State descriptor is the only key for access, changed events, and resource alias. */
export interface StateDef<S extends StateNode> extends Omit<
    DescriptorOptions,
    'stableId'
> {
    readonly stableId: string;

    readonly key: symbol;

    readonly create: () => S;

    readonly type: (value: S) => S;

    readonly changedEvent: EventDef<StateChanged<S>>;

    readonly resource: ResourceDef<S>;

    readonly options: StateOptions<S>;
}

/** Constructor form avoids a wrapper; factories remain available for closure-based state. */
export function state<S extends StateNode>(
    create: () => S,
    options: StateOptions<S>,
): StateDef<S>;
export function state<S extends StateBase<any, any>>(
    create: new () => S,
    options: StateOptions<S>,
): StateDef<S>;
export function state<S extends StateNode>(
    createOrConstructor: (() => S) | (new () => S),
    options: StateOptions<S>,
): StateDef<S> {
    if (
        !options ||
        typeof options.stableId !== 'string' ||
        options.stableId.length === 0
    ) {
        throw new Error('State requires a non-empty stableId');
    }

    const candidate = createOrConstructor as (() => S) & { prototype?: object };
    const prototype = candidate.prototype;
    const create =
        prototype && prototype instanceof StateBase
            ? () => {
                  return new (createOrConstructor as new () => S)();
              }
            : (createOrConstructor as () => S);
    const debug = options.name === undefined ? {} : { name: options.name };

    return Object.freeze({
        ...options,
        key: Symbol(options.name),
        create,
        type: (state: S) => {
            return state;
        },
        changedEvent: event<StateChanged<S>>(debug),
        resource: resource<S>(debug),
        options,
    });
}

interface StateEntry {
    readonly value: StateNode;

    readonly stableId: string | undefined;

    capture(): PendingBatch | undefined;

    save(context: CodecContext): unknown;

    prepare(value: unknown, context: CodecContext): () => void;

    dispose(): void;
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

    /** Registers state and a non-owning alias of the same instance in resources. */
    register<S extends StateNode>(descriptor: StateDef<S>): S {
        this.assertOpen();

        if (this.dispatching) {
            throw new Error('Cannot register state during dispatch');
        }

        if (this.nodes.has(descriptor.key)) {
            throw new Error('State already registered');
        }

        if (
            descriptor.stableId !== undefined &&
            (!descriptor.stableId ||
                [...this.nodes.values()].some((entry) => {
                    return entry.stableId === descriptor.stableId;
                }))
        ) {
            throw new Error('Duplicate or empty state stableId');
        }

        const value = descriptor.create();
        const entry: StateEntry = {
            value,
            stableId: descriptor.stableId,
            capture: () => {
                return value[takeBatch]((dirty) => {
                    return this.host.sendEvent(descriptor.changedEvent, {
                        state: value,
                        dirty: dirty as Parameters<S['markChanged']>[0],
                    });
                }, this.host);
            },
            save: (context) => {
                return descriptor.options.codec
                    ? descriptor.options.codec.write(
                          value.read() as ReturnType<S['read']>,
                          context,
                      )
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
                    return value[restoreData](data);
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
                    if (descriptor.options.onDelete) {
                        descriptor.options.onDelete(value);
                    } else {
                        value.dispose();
                    }
                } catch (error) {
                    errors.push(error);
                }

                if (errors.length) {
                    throw new AggregateError(errors, 'State dispose failed');
                }
            },
        };

        try {
            this.host.setResource(descriptor.resource, value, false);
        } catch (error) {
            value.dispose();

            throw error;
        }

        this.nodes.set(descriptor.key, entry);

        return value;
    }

    /** Returns the node for a specific descriptor without a user cast. */
    get<S extends StateNode>(descriptor: StateDef<S>): S {
        const value = this.tryGet(descriptor);

        if (value === undefined) {
            throw new Error('State is not registered');
        }

        return value;
    }

    /** State absence is explicit in the result type. */
    tryGet<S extends StateNode>(descriptor: StateDef<S>): S | undefined {
        this.assertOpen();

        return this.nodes.get(descriptor.key)?.value as S | undefined;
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
                const batch = entry.capture();

                if (batch) {
                    batches.push(batch);
                }
            }

            for (const batch of batches) {
                batch.send();
                batch.commit();
                completed++;
            }
        } catch (error) {
            const errors: unknown[] = [error];

            for (let i = completed; i < batches.length; i++) {
                try {
                    batches[i]?.rollback();
                } catch (rollbackError) {
                    errors.push(rollbackError);
                }
            }

            throw errors.length === 1
                ? error
                : new AggregateError(errors, 'State dispatch rollback failed');
        } finally {
            this.dispatching = false;
        }
    }

    /** Saves only nodes with an explicit stableId; dirty state, events, and runtime handles are not written. */
    save(context: CodecContext): unknown {
        this.assertOpen();

        if (this.dispatching) {
            throw new Error('Cannot save during state dispatch');
        }

        const records: { id: string; data: unknown }[] = [];

        for (const entry of this.nodes.values()) {
            if (entry.stableId !== undefined) {
                records.push({ id: entry.stableId, data: entry.save(context) });
            }
        }

        return records;
    }

    /** Validates the entire state snapshot before mutation; returns a one-shot application for the same registry. */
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
            if (entry.stableId !== undefined) {
                entries.set(entry.stableId, entry);
            }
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

    /** Releases every state once; an error in one node does not interrupt cleanup of the others. */
    dispose(): void {
        if (this.disposed) {
            return;
        }

        if (this.dispatching) {
            throw new Error('Cannot dispose during state dispatch');
        }

        this.disposed = true;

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

        if (errors.length) {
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
