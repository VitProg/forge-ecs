import type { CodecContext } from '../../descriptors.js';
import type { SnapshotEntityHeader, ValidatedSnapshotHeader } from './validation.js';
import { record } from './schema.js';

interface SnapshotReadableStore<Handle> {
    readonly handle: Handle;

    read(value: unknown, context: CodecContext): unknown;
}

export type SnapshotStoreBinding<Handle> =
    | (SnapshotReadableStore<Handle> & { readonly kind: 'component' })
    | (SnapshotReadableStore<Handle> & { readonly kind: 'multi' })
    | (SnapshotReadableStore<Handle> & {
          readonly kind: 'relation';
          readonly many: boolean;
      })
    | { readonly kind: 'tag'; readonly handle: Handle };

export type SnapshotResourceBinding<Handle> = SnapshotReadableStore<Handle>;

export interface SnapshotLoadHost<Store, Resource> {
    createCodecContext(epoch: number, ids: ReadonlyMap<number, number>): CodecContext;

    resolveStore(stableId: string): SnapshotStoreBinding<Store> | undefined;

    prepareState(value: unknown, context: CodecContext): () => void;

    resolveOwnedResource(stableId: string): SnapshotResourceBinding<Resource> | undefined;

    countOwnedStableResources(): number;
}

export interface PreparedSnapshotValue<Store> {
    readonly store: Store;

    readonly value: unknown;
}

export interface PreparedSnapshotEntity<Store> {
    readonly id: number;

    readonly values: readonly PreparedSnapshotValue<Store>[];
}

export interface PreparedSnapshotResource<Resource> {
    readonly resource: Resource;

    readonly value: unknown;
}

export interface PreparedSnapshotLoad<Store, Resource> {
    readonly generations: readonly number[];

    readonly entityGenerations: ReadonlyMap<number, number>;

    readonly entities: readonly PreparedSnapshotEntity<Store>[];

    readonly applyState: () => void;

    readonly resourceUpdates: readonly PreparedSnapshotResource<Resource>[];
}

function prepareEntityValue<Store, Resource>(
    entry: unknown,
    seen: Set<string>,
    context: CodecContext,
    host: SnapshotLoadHost<Store, Resource>,
): PreparedSnapshotValue<Store> {
    if (!record(entry) || typeof entry.type !== 'string' || seen.has(entry.type)) {
        throw new Error('Invalid/duplicate snapshot component');
    }

    seen.add(entry.type);

    const store = host.resolveStore(entry.type);

    if (!store) {
        throw new Error('Unknown snapshot component');
    }

    let value: unknown;

    if (store.kind === 'multi') {
        if (!Array.isArray(entry.value)) {
            throw new Error('Invalid Multi snapshot');
        }

        value = entry.value.map((item) => {
            return store.read(item, context);
        });
    } else if (store.kind === 'relation') {
        if (!Array.isArray(entry.value) || (!store.many && entry.value.length > 1)) {
            throw new Error('Invalid relation snapshot');
        }

        value = entry.value.map((item) => {
            return context.decodeGid(item);
        });
    } else if (store.kind === 'tag') {
        if (entry.value !== true) {
            throw new Error('Invalid tag snapshot');
        }

        value = true;
    } else {
        value = store.read(entry.value, context);
    }

    return { store: store.handle, value };
}

function prepareEntity<Store, Resource>(
    entity: SnapshotEntityHeader,
    context: CodecContext,
    host: SnapshotLoadHost<Store, Resource>,
): PreparedSnapshotEntity<Store> {
    const seen = new Set<string>();
    const values: PreparedSnapshotValue<Store>[] = [];

    for (const entry of entity.values) {
        values.push(prepareEntityValue(entry, seen, context, host));
    }

    return { id: entity.id, values };
}

/** Validates and decodes snapshot payloads before World begins its destructive reset phase. */
export function prepareSnapshotLoad<Store, Resource>(
    header: ValidatedSnapshotHeader,
    epoch: number,
    host: SnapshotLoadHost<Store, Resource>,
): PreparedSnapshotLoad<Store, Resource> {
    const context = host.createCodecContext(epoch, header.entityGenerations);
    const entities = header.entities.map((entity) => {
        return prepareEntity(entity, context, host);
    });

    const applyState = host.prepareState(header.state, context);
    const resourceUpdates: PreparedSnapshotResource<Resource>[] = [];
    const resourceIds = new Set<string>();

    for (const value of header.resources) {
        if (
            !record(value) ||
            typeof value.type !== 'string' ||
            resourceIds.has(value.type)
        ) {
            throw new Error('Invalid resource snapshot');
        }

        resourceIds.add(value.type);

        const resource = host.resolveOwnedResource(value.type);

        if (!resource) {
            throw new Error('Unknown resource snapshot');
        }

        resourceUpdates.push({
            resource: resource.handle,
            value: resource.read(value.value, context),
        });
    }

    if (resourceIds.size !== host.countOwnedStableResources()) {
        throw new Error('Resource snapshot schemas mismatch');
    }

    return {
        generations: header.generations,
        entityGenerations: header.entityGenerations,
        entities,
        applyState,
        resourceUpdates,
    };
}
