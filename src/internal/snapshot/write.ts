import type { CodecContext, EntityGID } from '../../descriptors.js';
import type { SavedEntry, SavedEntity, Snapshot } from './schema.js';

/** Provides existing world values for snapshot writing without invoking descriptor factories. */
export interface SnapshotSaveHost<Store, Resource> {
    readonly entities: Iterable<{ readonly id: number; readonly generation: number }>;
    readonly generations: readonly number[];
    stores(): Iterable<{
        readonly handle: Store;
        readonly stableId: string | undefined;
        readonly kind: 'component' | 'multi' | 'relation' | 'tag';
        has(id: number): boolean;
        get(id: number): unknown;
        write(value: unknown, context: CodecContext): unknown;
    }>;
    resources(): Iterable<{
        readonly stableId: string | undefined;
        readonly owned: boolean;
        write(context: CodecContext): unknown;
    }>;
    createCodecContext(): CodecContext;
    saveState(context: CodecContext): unknown;
}

/** Builds the existing JSON v1 format using stable IDs and values already created. */
export function createSnapshot<Store, Resource>(
    host: SnapshotSaveHost<Store, Resource>,
): Snapshot {
    const context = host.createCodecContext();
    const stores = [...host.stores()];
    const entities: SavedEntity[] = [];

    for (const entity of host.entities) {
        const values: SavedEntry[] = [];

        for (const store of stores) {
            if (!store.stableId || !store.has(entity.id)) {
                continue;
            }

            const value = store.get(entity.id);
            let saved: unknown;

            if (store.kind === 'tag') {
                saved = true;
            } else if (store.kind === 'multi') {
                saved = [...(value as { values(): Iterable<unknown> }).values()].map(
                    (item) => {
                        return store.write(item, context);
                    },
                );
            } else if (store.kind === 'relation') {
                saved = (value as readonly EntityGID[]).map((gid) => {
                    return context.encodeGid(gid);
                });
            } else {
                saved = store.write(value, context);
            }

            values.push({ type: store.stableId, value: saved });
        }

        entities.push({ id: entity.id, generation: entity.generation, values });
    }

    const resources: SavedEntry[] = [];
    const ids = new Set<string>();

    for (const resource of host.resources()) {
        if (!resource.owned || !resource.stableId) {
            continue;
        }

        if (ids.has(resource.stableId)) {
            throw new Error('Duplicate resource stable ID');
        }

        ids.add(resource.stableId);
        resources.push({ type: resource.stableId, value: resource.write(context) });
    }

    return {
        version: 1,
        generations: [...host.generations],
        entities,
        state: host.saveState(context),
        resources,
    };
}
