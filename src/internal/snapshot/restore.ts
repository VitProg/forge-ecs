import type { Entity } from '../../entity.js';
import type { EntityGID, MultiDef } from '../../descriptors.js';
import type { Store } from '../../world-internal.js';
import type { PreparedSnapshotEntity, PreparedSnapshotResource } from './prepare.js';
import { MAX_GENERATION } from './schema.js';

/** A reconstructed entity slot table, ready for World-owned assignment. */
export interface SnapshotEntityTable {
    readonly generations: number[];

    readonly entities: Entity[];

    readonly free: number[];
}

/** World-owned operations needed while applying prepared snapshot data. */
export interface SnapshotRestoreHost<Resource> {
    entity(id: number): Entity;

    createMulti(
        entity: Entity,
        definition: MultiDef<object>,
    ): {
        add(value: object): unknown;
    };

    install(id: number, store: Store, value: unknown): void;

    addInverse(store: Store, source: number, targets: readonly EntityGID[]): void;

    replaceResource(resource: Resource, value: unknown): void;

    invoke(action: () => unknown): unknown;
}

/** Rebuilds the entity/generation/free slots before World publishes the table. */
export function reconstructSnapshotEntityTable(
    generations: readonly number[],
    entityGenerations: ReadonlyMap<number, number>,
    epoch: number,
    createEntity: (id: number, generation: number, epoch: number) => Entity,
): SnapshotEntityTable {
    const nextGenerations = [...generations];
    const entities: Entity[] = Array.from({ length: generations.length });
    const free: number[] = [];

    for (let id = 0; id < generations.length; id++) {
        const generation = entityGenerations.get(id);

        if (generation === undefined) {
            if (generations[id]! < MAX_GENERATION) {
                free.push(id);
            }
        } else {
            entities[id] = createEntity(id, generation, epoch);
        }
    }

    return { generations: nextGenerations, entities, free };
}

/** Applies prepared entity payloads, resources, state and restore callback in order. */
export function restoreSnapshotPayload<Resource>(
    entities: readonly PreparedSnapshotEntity<Store>[],
    resourceUpdates: readonly PreparedSnapshotResource<Resource>[],
    applyState: () => unknown,
    onRestored: () => unknown,
    host: SnapshotRestoreHost<Resource>,
): void {
    for (const entity of entities) {
        for (const { store, value } of entity.values) {
            const definition = store.def;

            if (definition.kind === 'multi') {
                const multi = host.createMulti(
                    host.entity(entity.id),
                    definition as MultiDef<object>,
                );

                for (const item of value as object[]) {
                    multi.add(item);
                }
            } else {
                host.install(entity.id, store, value);

                if (definition.kind === 'relation') {
                    host.addInverse(store, entity.id, value as EntityGID[]);
                }
            }
        }
    }

    for (const update of resourceUpdates) {
        host.replaceResource(update.resource, update.value);
    }

    host.invoke(applyState);
    host.invoke(onRestored);
}
