import type { EntityGID } from '../descriptors.js';
import type { Entity } from '../entity.js';
import type { EntityRef, EntityTypeDef } from '../query-filters.js';
import type { NumericRecord, NumericSchema } from '../numeric.js';
import type { Store } from '../world-internal.js';

export interface PreparedEntityCopyValue {
    readonly store: Store;

    readonly value: unknown;
}

export interface EntityCopyHost {
    assertEntity(entity: Entity): void;

    resolveEntityRef(reference: EntityRef): Entity;

    store(definition: EntityTypeDef): Store;

    allStores(): Iterable<Store>;

    withStable<T>(operation: () => T): T;

    deleteStore(id: number, store: Store): boolean;

    install(id: number, store: Store, value: unknown): void;

    isAlive(gid: EntityGID): boolean;

    ensureMulti(entity: Entity, store: Store): void;

    addPreparedMulti(entity: Entity, store: Store, value: object): void;

    addInverse(store: Store, id: number, targets: EntityGID[]): void;

    createEntity(): Entity;

    destroyEntity(entity: Entity): void;

    destroyEntities(entities: readonly Entity[]): void;
}

function selectStores(types: readonly EntityTypeDef[], host: EntityCopyHost): Store[] {
    return types.length
        ? [
              ...new Set(
                  types.map((definition) => {
                      return host.store(definition);
                  }),
              ),
          ]
        : [...host.allStores()];
}

function prepareFromStores(
    source: Entity,
    stores: readonly Store[],
    host: EntityCopyHost,
): PreparedEntityCopyValue[] {
    const result: PreparedEntityCopyValue[] = [];

    host.withStable(() => {
        for (const store of stores) {
            if (!store.values.has(source.id)) {
                continue;
            }

            const original = store.numeric
                ? store.numeric.snapshot(source.id)
                : store.values.get(source.id);
            const value =
                store.def.kind === 'component'
                    ? store.copy(original)
                    : store.def.kind === 'multi'
                      ? (original as { values(): object[] }).values()
                            .map((item) => {
                                return store.copy(item);
                            })
                      : store.def.kind === 'relation'
                        ? [...(original as EntityGID[])]
                        : true;

            store.numeric?.validate(value as NumericRecord<NumericSchema>);
            result.push({ store, value });
        }
    });

    return result;
}

/** Validates and prepares all selected source values before any target mutation. */
export function prepareEntityCopy(
    source: Entity,
    types: readonly EntityTypeDef[],
    host: EntityCopyHost,
): PreparedEntityCopyValue[] {
    host.assertEntity(source);

    return prepareFromStores(source, selectStores(types, host), host);
}

/** Applies prepared values while retaining World-owned storage and relation operations. */
export function applyEntityCopy(
    target: Entity,
    values: readonly PreparedEntityCopyValue[],
    host: EntityCopyHost,
): void {
    for (const { store, value } of values) {
        host.assertEntity(target);
        host.deleteStore(target.id, store);

        if (store.def.kind === 'multi') {
            host.ensureMulti(target, store);

            for (const item of value as object[]) {
                host.addPreparedMulti(target, store, item);
            }
        } else {
            if (
                store.def.kind === 'relation' &&
                (value as EntityGID[]).some((gid) => {
                    return !host.isAlive(gid);
                })
            ) {
                throw new Error('Stale copied relation target');
            }

            host.install(target.id, store, value);

            if (store.def.kind === 'relation') {
                host.addInverse(store, target.id, value as EntityGID[]);
            }
        }
    }
}

/** Copies selected values and preserves target-only components. */
export function copyEntity(
    sourceRef: EntityRef,
    targetRef: EntityRef,
    types: readonly EntityTypeDef[],
    host: EntityCopyHost,
): Entity {
    const source = host.resolveEntityRef(sourceRef);
    const target = host.resolveEntityRef(targetRef);
    const selectedStores = types.length ? selectStores(types, host) : undefined;

    if (source === target) {
        return target;
    }

    host.assertEntity(source);
    const stores = selectedStores ?? selectStores(types, host);

    applyEntityCopy(target, prepareFromStores(source, stores, host), host);

    return target;
}

/** Creates one entity, applying a prepared copy with rollback if a hook fails. */
export function cloneEntity(
    source: Entity,
    types: readonly EntityTypeDef[],
    host: EntityCopyHost,
): Entity {
    const values = prepareEntityCopy(source, types, host);
    const target = host.createEntity();

    try {
        applyEntityCopy(target, values, host);
    } catch (error) {
        try {
            host.destroyEntity(target);
        } catch (cleanup) {
            throw new AggregateError([error, cleanup], 'Clone rollback failed');
        }

        throw error;
    }

    return target;
}

/** Deduplicates source references and rolls back all created entities on batch failure. */
export function cloneEntityBatch(
    references: Iterable<EntityRef>,
    types: readonly EntityTypeDef[],
    host: EntityCopyHost,
): readonly Entity[] {
    const sources = [
        ...new Set(
            [...references].map((reference) => {
                return host.resolveEntityRef(reference);
            }),
        ),
    ];
    const created: Entity[] = [];

    for (const type of types) {
        host.store(type);
    }

    try {
        for (const source of sources) {
            created.push(cloneEntity(source, types, host));
        }
    } catch (error) {
        try {
            host.destroyEntities(created);
        } catch (cleanup) {
            throw new AggregateError([error, cleanup], 'CloneEntities rollback failed');
        }

        throw error;
    }

    return created;
}
