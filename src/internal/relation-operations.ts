import type { EntityGID, RelationDef } from '../descriptors.js';
import { Entity } from '../entity.js';
import type { RelationIndex } from './relation-index.js';
import type { Store } from '../world-internal.js';

/** Host ports required by relation storage operations. */
export interface RelationOperationsHost {
    readonly identity: symbol;
    readonly epoch: number;
    readonly entitySlots: { get(id: number): Entity | undefined };
    readonly relationIndex: RelationIndex;
    assertMutable(): void;
    assertEntity(entity: Entity): void;
    isAlive(gid: EntityGID): boolean;
    store(def: RelationDef): Store;
    changedStructure(): void;
    removeInverse(store: Store, source: number, targets: readonly EntityGID[]): void;
    addInverse(store: Store, source: number, targets: readonly EntityGID[]): void;
    presence(store: Store, id: number, present: boolean): void;
    deleteStore(id: number, store: Store): boolean;
    resolve(gid: EntityGID): Entity | undefined;
}

/** Minimal interface for handling relations that target a destroyed entity. */
export interface RelationTargetDeletionHost {
    readonly relationIndex: RelationIndex;
    stores(): Iterable<Store>;
    getEntity(id: number): Entity | undefined;
    destroySource(entity: Entity): void;
    removeInverse(store: Store, source: number, targets: readonly EntityGID[]): void;
    addInverse(store: Store, source: number, targets: readonly EntityGID[]): void;
    deleteStore(id: number, store: Store): boolean;
}

/** Applies onTargetDelete to incoming relations, preserving order and collecting cleanup errors. */
export function cleanupIncomingRelationTargets(
    host: RelationTargetDeletionHost,
    target: Entity,
    errors: unknown[],
): void {
    for (const store of host.stores()) {
        if (store.def.kind !== 'relation') {
            continue;
        }

        const def = store.def as RelationDef;
        const reverse = host.relationIndex.sources(store.def.key, target.id);

        for (const source of [...(reverse ?? [])]) {
            const links = store.values.get(source) as EntityGID[] | undefined;

            if (
                !links?.some((gid) => {
                    return (
                        gid.id === target.id && gid.generation === target.gid.generation
                    );
                })
            ) {
                continue;
            }

            try {
                if (def.onTargetDelete === 'destroy-source') {
                    const entity = host.getEntity(source);

                    if (entity) {
                        host.destroySource(entity);
                    }
                } else {
                    const remaining = links.filter((gid) => {
                        return (
                            gid.id !== target.id ||
                            gid.generation !== target.gid.generation
                        );
                    });

                    host.removeInverse(store, source, links);

                    if (remaining.length) {
                        store.values.set(source, remaining);
                        host.addInverse(store, source, remaining);
                    } else {
                        host.deleteStore(source, store);
                    }
                }
            } catch (error) {
                errors.push(error);
            }
        }
    }
}

/** Adds a relation while preserving single-target replacement and reverse-index invariants. */
export function linkRelation(
    host: RelationOperationsHost,
    entity: Entity,
    def: RelationDef,
    target: Entity | EntityGID,
): void {
    host.assertMutable();
    host.assertEntity(entity);
    const gid = target instanceof Entity ? target.gid : target;

    if (!host.isAlive(gid)) {
        throw new Error('Stale or foreign relation target');
    }

    const store = host.store(def);
    const links = (store.values.get(entity.id) as EntityGID[] | undefined) ?? [];

    if (
        (def.many &&
            links.some((g) => {
                return g.id === gid.id && g.generation === gid.generation;
            })) ||
        (!def.many &&
            links.length === 1 &&
            links[0]!.id === gid.id &&
            links[0]!.generation === gid.generation)
    ) {
        return;
    }

    host.changedStructure();
    host.removeInverse(store, entity.id, links);

    if (!def.many) {
        links.length = 0;
    }

    if (
        !links.some((g) => {
            return g.id === gid.id && g.generation === gid.generation;
        })
    ) {
        links.push(gid);
    }

    store.values.set(entity.id, links);
    host.addInverse(store, entity.id, links);
    host.presence(store, entity.id, true);
}

/** Removes one target or the full relation component from an entity. */
export function unlinkRelation(
    host: RelationOperationsHost,
    id: number,
    def: RelationDef,
    target?: Entity | EntityGID,
): boolean {
    host.assertMutable();
    const store = host.store(def);

    if (!target) {
        return host.deleteStore(id, store);
    }

    const gid = target instanceof Entity ? target.gid : target;

    if (gid.world !== host.identity || gid.epoch !== host.epoch) {
        throw new Error('Foreign/stale relation target');
    }

    const links = (store.values.get(id) as EntityGID[] | undefined) ?? [];
    const next = links.filter((g) => {
        return g.id !== gid.id || g.generation !== gid.generation;
    });

    if (next.length === links.length) {
        return false;
    }

    host.changedStructure();
    host.removeInverse(store, id, links);

    if (next.length) {
        store.values.set(id, next);
        host.addInverse(store, id, next);
    } else {
        host.deleteStore(id, store);
    }

    return true;
}

/** Returns a defensive copy of outgoing relation GIDs. */
export function relationTargets(
    host: RelationOperationsHost,
    id: number,
    def: RelationDef,
): readonly EntityGID[] {
    return [...((host.store(def).values.get(id) as EntityGID[] | undefined) ?? [])];
}

/** Resolves incoming relation sources after validating the target GID. */
export function relationSources(
    host: RelationOperationsHost,
    def: RelationDef,
    target: Entity | EntityGID,
): readonly Entity[] {
    const gid = target instanceof Entity ? target.gid : target;

    if (!host.isAlive(gid)) {
        throw new Error('Stale/foreign target');
    }

    host.store(def);
    const result: Entity[] = [];

    for (const id of host.relationIndex.sources(def.key, gid.id) ?? []) {
        const entity = host.entitySlots.get(id);

        if (entity) {
            result.push(entity);
        }
    }

    return result;
}

/** Resolves one adjacency list for graph traversal. */
export function relationNeighbors(
    host: RelationOperationsHost,
    def: RelationDef,
    entity: Entity,
    direction: 'outgoing' | 'incoming',
): Entity[] {
    const store = host.store(def);

    if (def.kind !== 'relation') {
        throw new TypeError('Graph requires a relation descriptor');
    }

    if (direction === 'incoming') {
        const result: Entity[] = [];

        for (const id of host.relationIndex.sources(def.key, entity.id) ?? []) {
            const neighbor = host.entitySlots.get(id);

            if (neighbor) {
                result.push(neighbor);
            }
        }

        return result;
    }

    const result: Entity[] = [];

    for (const gid of (store.values.get(entity.id) as EntityGID[] | undefined) ?? []) {
        const neighbor = host.resolve(gid);

        if (neighbor) {
            result.push(neighbor);
        }
    }

    return result;
}
