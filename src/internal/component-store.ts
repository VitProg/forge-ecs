import type {
    CodecContext,
    ComponentDef,
    MultiDef,
    RelationDef,
    TagDef,
} from '../descriptors.js';
import { NumericSlots } from '../numeric.js';
import type { NumericRecord, NumericSchema } from '../numeric.js';
import type { FlatSchema } from './snapshot/flat-codec.js';
import { checkFlat, schemaOf } from './snapshot/flat-codec.js';
import { IdStore } from '../world-internal.js';
import type { Store, ValueSlots } from '../world-internal.js';

export interface ComponentStoreHost {
    invoke<T>(operation: () => T): T;
}

export function createValueStore<T extends object>(
    def: ComponentDef<T> | MultiDef<T>,
    index: number,
    host: ComponentStoreHost,
): Store {
    const numeric =
        def.kind === 'component' && def.numeric
            ? new NumericSlots(def.numeric)
            : undefined;
    const values: ValueSlots = numeric
        ? {
              has: (id) => {
                  return numeric.has(id);
              },
              get: (id) => {
                  return numeric.get(id);
              },
              set: (id, value) => {
                  return numeric.set(id, value as NumericRecord<NumericSchema>);
              },
              delete: (id) => {
                  return numeric.delete(id);
              },
              keys: () => {
                  return numeric.keys();
              },
              clear: () => {
                  return numeric.release();
              },
          }
        : new IdStore();
    const copy = (value: T): T => {
        return def.clone
            ? host.invoke(() => {
                  return def.clone!(value);
              })
            : { ...value };
    };
    let schema: FlatSchema | undefined;
    const observe = (value: unknown): void => {
        if (!def.codec && schema === undefined) {
            try {
                schema = schemaOf(value);
            } catch {
                /* Complex payloads require an explicit codec only when saved. */
            }
        }
    };

    return {
        def,
        bits: new Uint32Array(1),
        values,
        index,
        deletePayload: def.onDelete !== undefined,
        ...(numeric ? { numeric } : {}),
        create: () => {
            return host.invoke(def.create);
        },
        copy: (value) => {
            return copy(value as T);
        },
        observe,
        add: (value) => {
            observe(value);

            try {
                if (def.onAdd) {
                    host.invoke(() => {
                        return def.onAdd!(value as T);
                    });
                }
            } catch (error) {
                try {
                    host.invoke(() => {
                        return def.onDelete?.(value as T);
                    });
                } catch (cleanup) {
                    throw new AggregateError(
                        [error, cleanup],
                        'Component OnAdd rollback failed',
                    );
                }

                throw error;
            }
        },
        remove: (value) => {
            if (def.onDelete) {
                host.invoke(() => {
                    return def.onDelete!(value as T);
                });
            }
        },
        write: (value, context) => {
            if (def.codec) {
                return host.invoke(() => {
                    return def.codec!.write(value as T, context);
                });
            }

            observe(value);

            if (!schema) {
                throw new Error('Complex component requires explicit codec');
            }

            return checkFlat(value, schema);
        },
        read: (value, context) => {
            const result = def.codec
                ? host.invoke(() => {
                      return def.codec!.read(value, context);
                  })
                : schema
                  ? checkFlat(value, schema)
                  : undefined;

            if (result === undefined) {
                throw new Error(
                    'Fresh world load requires explicit FlatCodec or custom codec',
                );
            }

            numeric?.validate(result as NumericRecord<NumericSchema>);

            return result;
        },
    };
}

export function createSimpleStore(def: TagDef | RelationDef, index: number): Store {
    return {
        def,
        bits: new Uint32Array(1),
        values: new IdStore(),
        index,
        deletePayload: false,
        create: () => {
            return true;
        },
        copy: (value) => {
            return value;
        },
        add: () => {
            /* Tags and relations have no payload lifecycle. */
        },
        remove: () => {
            /* No payload resources to release. */
        },
        observe: () => {
            /* Presence is tracked by the store bitset. */
        },
        write: (value) => {
            return value;
        },
        read: (value) => {
            return value;
        },
    };
}

export function setStorePresence(store: Store, id: number, present: boolean): boolean {
    const index = id >>> 5;

    if (index >= store.bits.length) {
        const bits = new Uint32Array(Math.max(index + 1, store.bits.length * 2));

        bits.set(store.bits);
        store.bits = bits;
    }

    const bit = 1 << (id & 31);
    const previous = store.bits[index]!;
    const next = present ? previous | bit : previous & ~bit;

    store.bits[index] = next;

    return previous !== next;
}

export function installStoreValue(store: Store, id: number, value: unknown): void {
    store.numeric?.validate(value as NumericRecord<NumericSchema>);
    store.add(value);

    try {
        store.values.set(id, value);
    } catch (error) {
        try {
            store.remove(value);
        } catch (cleanup) {
            throw new AggregateError(
                [error, cleanup],
                'Component storage rollback failed',
            );
        }

        throw error;
    }
}
