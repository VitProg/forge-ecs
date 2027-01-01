import { createHandle } from './handle.js';
import { flatRecord } from './codec.js';
import { takeBatch, restoreData } from './internal.js';
import type { PendingBatch, StateEntry, StateNode, SectionRecord } from './internal.js';
import type { CodecContext } from '../descriptors.js';
import type {
    StateDef,
    StateDispatchObservation,
    StateHandle,
    StateHost,
} from './types.js';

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
