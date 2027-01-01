import type { ComponentDef } from '../descriptors.js';
import type {
    ComponentEntries,
    ComponentToken,
    EntityRef,
    EntityTypeDef,
} from '../query-filters.js';
import type { Entity } from '../entity.js';
import type { NumericRecord, NumericSchema } from '../numeric.js';
import type { Store } from '../world-internal.js';

/** The subset of World operations required for entity batches. */
export interface NewEntitiesHost {
    assertMutable(): void;
    newEntity(): Entity;
    invoke<T>(callback: () => T): T;
    destroyEntities(values: Iterable<EntityRef>): number;
}

/** Minimal interface for normalizing references and destroying entities. */
export interface DestroyEntitiesHost {
    assertMutable(): void;
    resolveEntityRef(value: EntityRef, staleAllowed: boolean): Entity | undefined;
    destroyEntity(entity: Entity): void;
}

/** Minimal interface for preparing and applying a set of components. */
export interface SetManyHost {
    assertMutable(): void;
    assertEntity(entity: Entity): void;
    store(type: EntityTypeDef): Store;
    enterStable(): void;
    exitStable(): void;
    deleteStore(id: number, store: Store): void;
    install(id: number, store: Store, value: unknown): void;
}

/** Minimal interface for adding default components. */
export interface AddManyHost {
    assertMutable(): void;
    assertEntity(entity: Entity): void;
    store(type: EntityTypeDef): Store;
    ensure(entity: Entity, def: ComponentDef<object>): void;
}

/** Minimal interface for removing a set of components. */
export interface DeleteManyHost {
    assertMutable(): void;
    assertEntity(entity: Entity): void;
    store(type: EntityTypeDef): Store;
    deleteStore(id: number, store: Store): void;
}

/** Creates a batch and destroys any entities already created if the initializer fails. */
export function runNewEntities(
    host: NewEntitiesHost,
    count: number,
    initialize?: (entity: Entity, index: number) => void,
): readonly Entity[] {
    host.assertMutable();

    if (!Number.isSafeInteger(count) || count < 0) {
        throw new RangeError('Invalid entity count');
    }

    const created: Entity[] = [];

    try {
        for (let i = 0; i < count; i++) {
            const entity = host.newEntity();

            created.push(entity);

            if (initialize) {
                host.invoke(() => {
                    return initialize(entity, i);
                });
            }
        }
    } catch (error) {
        try {
            host.destroyEntities(created);
        } catch (cleanup) {
            throw new AggregateError([error, cleanup], 'NewEntities rollback failed');
        }

        throw error;
    }

    return created;
}

/** Destroys unique live entities and aggregates errors from each destruction. */
export function runDestroyEntities(
    host: DestroyEntitiesHost,
    values: Iterable<EntityRef>,
): number {
    host.assertMutable();

    const entities = new Set<Entity>();

    for (const value of values) {
        const entity = host.resolveEntityRef(value, true);

        if (entity) {
            entities.add(entity);
        }
    }

    const errors: unknown[] = [];

    for (const entity of entities) {
        if (entity.isAlive) {
            try {
                host.destroyEntity(entity);
            } catch (error) {
                errors.push(error);
            }
        }
    }

    if (errors.length) {
        throw new AggregateError(errors, 'Batch entity cleanup failed');
    }

    return [...entities].filter((entity) => {
        return !entity.isAlive;
    }).length;
}

/** Prepares every value before the first replacement, then applies them in order. */
export function runSetMany<const D extends readonly ComponentToken[]>(
    host: SetManyHost,
    entity: Entity,
    entries: ComponentEntries<D>,
): void {
    host.assertMutable();
    host.assertEntity(entity);

    const prepared: { store: Store; value: unknown }[] = [];

    host.enterStable();

    try {
        for (const [def, value] of entries) {
            if (def.kind !== 'component') {
                throw new TypeError('SetMany requires component descriptors');
            }

            const store = host.store(def);
            const copy = store.copy(value);

            store.numeric?.validate(copy as NumericRecord<NumericSchema>);
            prepared.push({ store, value: copy });
        }
    } finally {
        host.exitStable();
    }

    for (const { store, value } of prepared) {
        host.assertEntity(entity);
        host.deleteStore(entity.id, store);
        host.install(entity.id, store, value);
    }
}

/** Adds default values for all specified component descriptors. */
export function runAddMany(
    host: AddManyHost,
    entity: Entity,
    defs: readonly ComponentToken[],
): void {
    host.assertMutable();
    host.assertEntity(entity);

    const stores = defs.map((def) => {
        const store = host.store(def);

        if (store.def.kind !== 'component') {
            throw new TypeError('AddMany requires components');
        }

        return store;
    });

    for (const store of stores) {
        host.ensure(entity, store.def as ComponentDef<object>);
    }
}

/** Removes all present unique stores and aggregates cleanup errors. */
export function runDeleteMany(
    host: DeleteManyHost,
    entity: Entity,
    defs: readonly EntityTypeDef[],
): number {
    host.assertMutable();
    host.assertEntity(entity);

    const stores = new Set(
        defs.map((def) => {
            return host.store(def);
        }),
    );
    const errors: unknown[] = [];
    let count = 0;

    for (const store of stores) {
        host.assertEntity(entity);

        if (store.values.has(entity.id)) {
            count++;

            try {
                host.deleteStore(entity.id, store);
            } catch (error) {
                errors.push(error);
            }
        }
    }

    if (errors.length) {
        throw new AggregateError(errors, 'DeleteMany cleanup failed');
    }

    return count;
}
