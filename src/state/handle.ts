import { createSectionMasks, sectionMask } from './sections.js';
import { takeBatch, restoreData } from './internal.js';
import type { PendingBatch, StateNode } from './internal.js';
import type {
    DetailedChangeBatch,
    StateAccess,
    StateContext,
    StateDef,
    StateHandle,
    StateHost,
} from './types.js';
import type { SectionRecord } from './internal.js';

/** Creates a closure-backed runtime handle; snapshot data is independent from runtime context. */
export function createHandle<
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
