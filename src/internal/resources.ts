import type { CodecContext, ResourceDef } from '../descriptors.js';
import { flat } from './snapshot/flat-codec.js';

export interface ResourceEntry {
    readonly def: ResourceDef<any>;

    value: unknown;

    readonly owned: boolean;

    remove(): void;

    write(context: CodecContext): unknown;

    read(value: unknown, context: CodecContext): unknown;

    replace(value: unknown): void;
}

export interface ResourceRegistryHost {
    assertOpen(): void;

    invoke<T>(operation: () => T): T;
}

/** Owns resource registration, stable IDs, values, and lifecycle hooks for one World. */
export class ResourceRegistry {
    private readonly entriesByKey = new Map<symbol, ResourceEntry>();

    constructor(private readonly host: ResourceRegistryHost) {}

    set<T>(def: ResourceDef<T>, value: T, owned = true): void {
        this.host.assertOpen();

        if (
            def.stableId !== undefined &&
            (!def.stableId ||
                [...this.entriesByKey.values()].some((entry) => {
                    return (
                        entry.def.key !== def.key && entry.def.stableId === def.stableId
                    );
                }))
        ) {
            throw new Error('Duplicate/empty resource stable ID');
        }

        const old = this.entriesByKey.get(def.key);

        if (old && old.value === value && old.owned === owned) {
            return;
        }

        this.delete(def);

        const entry: ResourceEntry = {
            def,
            value,
            owned,
            remove: () => {
                if (entry.owned) {
                    this.host.invoke(() => {
                        return def.onDelete?.(entry.value as T);
                    });
                }
            },
            write: (context) => {
                return def.codec
                    ? this.host.invoke(() => {
                          return def.codec!.write(entry.value as T, context);
                      })
                    : flat(entry.value, entry.value);
            },
            read: (data, context) => {
                return def.codec
                    ? this.host.invoke(() => {
                          return def.codec!.read(data, context);
                      })
                    : flat(data, entry.value);
            },
            replace: (data) => {
                this.entriesByKey.delete(def.key);
                entry.remove();
                this.set(def, data as T, owned);
            },
        };

        this.entriesByKey.set(def.key, entry);

        if (owned) {
            try {
                this.host.invoke(() => {
                    return def.onAdd?.(value);
                });
            } catch (error) {
                this.entriesByKey.delete(def.key);

                try {
                    entry.remove();
                } catch (cleanup) {
                    throw new AggregateError(
                        [error, cleanup],
                        'Resource OnAdd rollback failed',
                    );
                }

                throw error;
            }
        }
    }

    get<T>(def: ResourceDef<T>): T {
        this.host.assertOpen();

        const entry = this.entriesByKey.get(def.key);

        if (!entry) {
            throw new Error('Resource absent');
        }

        return entry.value as T;
    }

    tryGet<T>(def: ResourceDef<T>): T | undefined {
        this.host.assertOpen();

        return this.entriesByKey.get(def.key)?.value as T | undefined;
    }

    delete<T>(def: ResourceDef<T>): boolean {
        const entry = this.entriesByKey.get(def.key);

        if (!entry) {
            return false;
        }

        this.entriesByKey.delete(def.key);
        entry.remove();

        return true;
    }

    getEntry(key: symbol): ResourceEntry | undefined {
        return this.entriesByKey.get(key);
    }

    has(key: symbol): boolean {
        return this.entriesByKey.has(key);
    }

    values(): IterableIterator<ResourceEntry> {
        return this.entriesByKey.values();
    }

    entries(): IterableIterator<[symbol, ResourceEntry]> {
        return this.entriesByKey.entries();
    }

    findOwnedStableId(stableId: string): ResourceEntry | undefined {
        return [...this.entriesByKey.values()].find((entry) => {
            return entry.owned && entry.def.stableId === stableId;
        });
    }

    countOwnedStableIds(): number {
        return [...this.entriesByKey.values()].filter((entry) => {
            return entry.owned && entry.def.stableId;
        }).length;
    }
}
