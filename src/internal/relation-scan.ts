import type { EntityGID, RelationDef } from '../descriptors.js';
import type { Entity } from '../entity.js';
import type {
    RelationScanCursor,
    RelationScanOptions,
    RelationScanResult,
} from '../world-types.js';
import type { RelationScanPosition, Store } from '../world-internal.js';
import type { RelationIndex } from './relation-index.js';

/** Host ports keep world validation and opaque cursor ownership in the coordinator. */
export interface RelationScanHost {
    readonly structureVersion: number;
    readonly relationIndex: RelationIndex;
    getEntity(id: number): Entity | undefined;
    assertOpen(): void;
    store(def: RelationDef): Store;
    entityRef(value: Entity | EntityGID): Entity | undefined;
    isAlive(gid: EntityGID): boolean;
    getScanPosition(cursor: RelationScanCursor): RelationScanPosition | undefined;
    consumeScanPosition(cursor: RelationScanCursor): void;
    putScanPosition(cursor: RelationScanCursor, position: RelationScanPosition): void;
}

/** Reads a bounded page of outgoing or incoming links. Cursors are single-use and version-bound. */
export function scanRelations(
    host: RelationScanHost,
    def: RelationDef,
    target: Entity | EntityGID,
    options: RelationScanOptions = {},
): RelationScanResult {
    host.assertOpen();
    const { direction = 'outgoing', cursor, limit = 100, maxVisited = 1000 } = options;

    if (direction !== 'outgoing' && direction !== 'incoming') {
        throw new RangeError('Invalid relation scan direction');
    }

    if (
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        !Number.isSafeInteger(maxVisited) ||
        maxVisited < 1
    ) {
        throw new RangeError('Relation scan limits must be positive safe integers');
    }

    if (def.kind !== 'relation') {
        throw new TypeError('Expected a relation descriptor');
    }

    const store = host.store(def);
    const entity = host.entityRef(target)!;
    const version = host.structureVersion;
    let position: RelationScanPosition;

    if (cursor !== undefined) {
        const previous = host.getScanPosition(cursor);

        if (
            !previous ||
            previous.definition !== def ||
            previous.entity !== entity ||
            previous.direction !== direction ||
            previous.version !== version
        ) {
            throw new RangeError('Invalid, consumed or stale relation scan cursor');
        }

        host.consumeScanPosition(cursor);
        position = previous;
    } else {
        const incoming = host.relationIndex.sources(def.key, entity.id);
        const links: readonly EntityGID[] | ReadonlySet<number> | undefined =
            direction === 'outgoing'
                ? (store.values.get(entity.id) as EntityGID[] | undefined)
                : incoming;
        const remaining =
            links === undefined ? 0 : 'size' in links ? links.size : links.length;

        if (!links || remaining === 0) {
            return {
                targets: [],
                nextCursor: null,
                visited: 0,
                structuralVersion: version,
                complete: true,
            };
        }

        position = {
            definition: def,
            entity,
            direction,
            version,
            iterator: links.values(),
            remaining,
        };
    }

    const targets: EntityGID[] = [];
    let visited = 0;

    while (position.remaining > 0 && visited < maxVisited && targets.length < limit) {
        const item = position.iterator.next();

        if (item.done) {
            position.remaining = 0;
            break;
        }

        position.remaining--;
        visited++;

        if (typeof item.value === 'number') {
            // Reverse index entries use slots. Structural mutation invalidates their cursor.
            const source = host.getEntity(item.value);

            if (source) {
                targets.push(source.gid);
            }
        } else if (host.isAlive(item.value)) {
            targets.push(item.value);
        }
    }

    const complete = position.remaining === 0;
    let nextCursor: RelationScanCursor | null = null;

    if (!complete) {
        nextCursor = Object.freeze({}) as RelationScanCursor;
        host.putScanPosition(nextCursor, position);
    }

    return { targets, nextCursor, visited, structuralVersion: version, complete };
}
