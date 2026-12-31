import { all } from '@forge-ecs/core';
import type {
    ComponentDef,
    Entity,
    EntityGID,
    NumericDef,
    NumericField,
    NumericRecord,
    NumericSchema,
    TagDef,
    World,
} from '@forge-ecs/core';

/** Finite default query guard measured in visited grid cells, not a performance claim. */
export const DEFAULT_MAX_CELLS_PER_QUERY = 16_384;

export interface Point2D {
    readonly x: number;
    readonly y: number;
}

export interface SpatialQueryOptions {
    /** Every tag in this list must be present on a candidate entity. */
    readonly allTags?: readonly TagDef[];

    /** Excludes only this exact world, epoch, id, and generation identity. */
    readonly exclude?: Entity;
}

export interface SpatialIndexOptions<TPosition extends object> {
    readonly position: ComponentDef<TPosition>;

    readonly readPosition: (position: Readonly<TPosition>) => Point2D;

    readonly cellSize: number;

    readonly maxCellsPerQuery?: number;
}

export interface SpatialIndex {
    update(entity: Entity): void;

    /** Upserts each entity in iteration order. Entries omitted from the iterable are retained. */
    updateMany(entities: Iterable<Entity>): void;

    remove(entity: Entity): boolean;

    clear(): void;

    dispose(): void;

    queryRadius(center: Point2D, radius: number, options?: SpatialQueryOptions): Entity[];

    /** Reuses target and returns broadphase candidates in cells touching the radius bounds. */
    queryCandidatesInto(
        center: Point2D,
        radius: number,
        target: Entity[],
        options?: SpatialQueryOptions,
    ): Entity[];

    /** Reuses target and returns exact point-radius matches. */
    queryRadiusInto(
        center: Point2D,
        radius: number,
        target: Entity[],
        options?: SpatialQueryOptions,
    ): Entity[];

    nearest(
        center: Point2D,
        maxRadius: number,
        options?: SpatialQueryOptions,
    ): Entity | undefined;

    anyInRadius(center: Point2D, radius: number, options?: SpatialQueryOptions): boolean;
}

/** Numeric position component whose typed columns provide the indexed x/y fields. */
export type NumericXYSchema = NumericSchema & {
    readonly x: NumericField;
    readonly y: NumericField;
};

/** Spatial index created from an x/y numeric component. */
export interface NumericSpatialIndex<S extends NumericXYSchema> extends SpatialIndex {
    /** Upserts all matching entities directly from their numeric columns. */
    updateNumericColumns(): void;
}

interface CellRange {
    readonly minX: number;
    readonly maxX: number;
    readonly minY: number;
    readonly maxY: number;
}

interface SpatialEntry {
    readonly gid: EntityGID;
    readonly key: string;
    readonly x: number;
    readonly y: number;
    readonly cellKey: string;
}

interface SpatialMatch {
    readonly entity: Entity;
    readonly distance: number;
}

const MAX_CELL_COORDINATE = Number.MAX_SAFE_INTEGER - 1;

/** Creates a world-bound 2D hash index over point centers. */
export function createSpatialIndex<S extends NumericXYSchema>(
    ecs: World,
    options: SpatialIndexOptions<NumericRecord<S>> & { readonly position: NumericDef<S> },
): NumericSpatialIndex<S>;
export function createSpatialIndex<TPosition extends object>(
    ecs: World,
    options: SpatialIndexOptions<TPosition>,
): SpatialIndex;
export function createSpatialIndex<TPosition extends object>(
    ecs: World,
    options: SpatialIndexOptions<TPosition>,
): SpatialIndex | NumericSpatialIndex<NumericXYSchema> {
    assertPositiveFinite(options.cellSize, 'cellSize');

    if (typeof options.readPosition !== 'function') {
        throw new TypeError('readPosition must be a function.');
    }

    const position = options.position;
    const readPosition = options.readPosition;
    const cellSize = options.cellSize;
    const maxCellsPerQuery = options.maxCellsPerQuery ?? DEFAULT_MAX_CELLS_PER_QUERY;

    if (!Number.isSafeInteger(maxCellsPerQuery) || maxCellsPerQuery < 1) {
        throw new RangeError('maxCellsPerQuery must be a positive safe integer.');
    }

    const entries = new Map<string, SpatialEntry>();
    const cells = new Map<string, Set<string>>();
    let ownerWorld: symbol | undefined;
    let disposed = false;
    let readingPosition = false;

    const assertUsable = (): void => {
        if (disposed) {
            throw new Error('Spatial index has been disposed.');
        }

        if (readingPosition) {
            throw new Error(
                'Spatial index methods cannot be re-entered by readPosition.',
            );
        }
    };

    const getCellKey = (x: number, y: number): string => {
        const cellX = toCellCoordinate(x, cellSize);
        const cellY = toCellCoordinate(y, cellSize);

        return `${cellX},${cellY}`;
    };

    const removeEntry = (entry: SpatialEntry): void => {
        entries.delete(entry.key);

        const cell = cells.get(entry.cellKey);

        if (!cell) {
            return;
        }

        cell.delete(entry.key);

        if (cell.size === 0) {
            cells.delete(entry.cellKey);
        }
    };

    const pointFromEntity = (entity: Entity): Point2D => {
        readingPosition = true;

        try {
            const componentValue = entity.read(position);
            const point = readPosition(componentValue);

            validatePoint(point, 'readPosition result');

            return {
                x: point.x,
                y: point.y,
            };
        } finally {
            readingPosition = false;
        }
    };

    const getCellRange = (center: Point2D, radius: number): CellRange => {
        validatePoint(center, 'query center');
        validateRadius(radius, 'query radius');

        const minWorldX = center.x - radius;
        const maxWorldX = center.x + radius;
        const minWorldY = center.y - radius;
        const maxWorldY = center.y + radius;

        if (
            !Number.isFinite(minWorldX) ||
            !Number.isFinite(maxWorldX) ||
            !Number.isFinite(minWorldY) ||
            !Number.isFinite(maxWorldY)
        ) {
            throw new RangeError('Query bounds exceed the finite numeric range.');
        }

        const range = {
            minX: toCellCoordinate(minWorldX, cellSize),
            maxX: toCellCoordinate(maxWorldX, cellSize),
            minY: toCellCoordinate(minWorldY, cellSize),
            maxY: toCellCoordinate(maxWorldY, cellSize),
        };
        const width = range.maxX - range.minX + 1;
        const height = range.maxY - range.minY + 1;

        if (
            width > maxCellsPerQuery ||
            height > maxCellsPerQuery ||
            width > maxCellsPerQuery / height
        ) {
            throw new RangeError(
                'Spatial query covers more cells than maxCellsPerQuery.',
            );
        }

        return range;
    };

    const candidateEntries = function* (
        range: CellRange,
    ): IterableIterator<SpatialEntry> {
        for (let cellY = range.minY; cellY <= range.maxY; cellY += 1) {
            for (let cellX = range.minX; cellX <= range.maxX; cellX += 1) {
                const cell = cells.get(`${cellX},${cellY}`);

                if (!cell) {
                    continue;
                }

                for (const key of cell) {
                    const entry = entries.get(key);

                    if (entry) {
                        yield entry;
                    }
                }
            }
        }
    };

    const matchesOptions = (
        entity: Entity,
        entry: SpatialEntry,
        queryOptions: SpatialQueryOptions | undefined,
    ): boolean => {
        const excluded = queryOptions?.exclude;

        if (excluded && sameGid(excluded.gid, entry.gid)) {
            return false;
        }

        for (const tag of queryOptions?.allTags ?? []) {
            if (!entity.has(tag)) {
                return false;
            }
        }

        return true;
    };

    const matchingEntities = function* (
        center: Point2D,
        radius: number,
        queryOptions?: SpatialQueryOptions,
    ): IterableIterator<SpatialMatch> {
        assertUsable();

        const range = getCellRange(center, radius);

        for (const entry of candidateEntries(range)) {
            const entity = ecs.resolve(entry.gid);

            if (!entity) {
                removeEntry(entry);
                continue;
            }

            const distance = Math.hypot(entry.x - center.x, entry.y - center.y);

            if (distance > radius || !matchesOptions(entity, entry, queryOptions)) {
                continue;
            }

            yield { entity, distance };
        }
    };

    const queryRadius = (
        center: Point2D,
        radius: number,
        queryOptions?: SpatialQueryOptions,
    ): Entity[] => {
        const result: Entity[] = [];

        for (const match of matchingEntities(center, radius, queryOptions)) {
            result.push(match.entity);
        }

        return result;
    };

    const fillCandidates = (
        center: Point2D,
        radius: number,
        target: Entity[],
        queryOptions: SpatialQueryOptions | undefined,
        exactRadius: boolean,
    ): Entity[] => {
        assertUsable();
        target.length = 0;
        const range = getCellRange(center, radius);

        for (const entry of candidateEntries(range)) {
            const entity = ecs.resolve(entry.gid);

            if (!entity) {
                removeEntry(entry);
                continue;
            }

            if (
                (exactRadius &&
                    Math.hypot(entry.x - center.x, entry.y - center.y) > radius) ||
                !matchesOptions(entity, entry, queryOptions)
            ) {
                continue;
            }

            target.push(entity);
        }

        return target;
    };

    const upsertEntityAt = (entity: Entity, x: number, y: number): void => {
        assertUsable();

        if (!ecs.isEntityAlive(entity)) {
            throw new Error('Cannot index a stale or foreign entity.');
        }

        validateCoordinates(x, y, 'spatial position');
        const gid = entity.gid;
        const cellKey = getCellKey(x, y);
        const key = gidKey(gid);
        const previous = entries.get(key);

        if (previous && previous.gid.world !== gid.world) {
            throw new Error('Spatial index world identity mismatch.');
        }

        if (ownerWorld && ownerWorld !== gid.world) {
            throw new Error(
                'Spatial index cannot contain entities from multiple worlds.',
            );
        }

        if (previous?.cellKey === cellKey) {
            entries.set(key, {
                gid,
                key,
                x,
                y,
                cellKey,
            });

            return;
        }

        if (previous) {
            removeEntry(previous);
        }

        ownerWorld = gid.world;
        const entry = { gid, key, x, y, cellKey };
        const cell = cells.get(cellKey) ?? new Set<string>();

        cell.add(key);
        cells.set(cellKey, cell);
        entries.set(key, entry);
    };

    const updateEntity = (entity: Entity): void => {
        assertUsable();

        if (!ecs.isEntityAlive(entity)) {
            throw new Error('Cannot index a stale or foreign entity.');
        }

        const point = pointFromEntity(entity);

        if (!ecs.isEntityAlive(entity)) {
            throw new Error('Entity became stale while readPosition was running.');
        }

        upsertEntityAt(entity, point.x, point.y);
    };

    const updateNumericColumns = (): void => {
        assertUsable();

        if (!('numeric' in position) || !position.numeric) {
            throw new TypeError(
                'updateNumericColumns requires a numeric position component.',
            );
        }

        if (!('x' in position.numeric) || !('y' in position.numeric)) {
            throw new TypeError(
                'Numeric position component must provide x and y fields.',
            );
        }

        const numericPosition = position as unknown as NumericDef<NumericXYSchema>;
        const numericQuery = ecs.query(all(numericPosition));

        numericQuery.forEachColumns((ids, columns) => {
            const entitiesById = new Map<number, Entity>();

            for (const entity of ecs.query(all(numericPosition))) {
                entitiesById.set(entity.id, entity);
            }

            for (const id of ids) {
                const entity = entitiesById.get(id);

                if (!entity || !ecs.isEntityAlive(entity)) {
                    throw new Error(
                        'Numeric column IDs must belong to live entities in this world.',
                    );
                }

                upsertEntityAt(entity, columns.x[id], columns.y[id]);
            }
        });
    };

    return {
        updateNumericColumns,

        update(entity: Entity): void {
            updateEntity(entity);
        },

        updateMany(entities: Iterable<Entity>): void {
            assertUsable();

            // Deliberately incremental. If an iterator or position reader throws, earlier
            // entities remain updated and later entities are not visited.
            for (const entity of entities) {
                updateEntity(entity);
            }
        },

        remove(entity: Entity): boolean {
            assertUsable();

            const gid = entity.gid;

            if (!ownerWorld || gid.world !== ownerWorld) {
                return false;
            }

            const entry = entries.get(gidKey(gid));

            if (!entry || !sameGid(entry.gid, gid)) {
                return false;
            }

            removeEntry(entry);

            return true;
        },

        clear(): void {
            assertUsable();
            entries.clear();
            cells.clear();
        },

        dispose(): void {
            if (disposed) {
                return;
            }

            if (readingPosition) {
                throw new Error('Spatial index cannot be disposed during readPosition.');
            }

            entries.clear();
            cells.clear();
            disposed = true;
        },

        queryRadius,

        queryCandidatesInto(center, radius, target, queryOptions): Entity[] {
            return fillCandidates(center, radius, target, queryOptions, false);
        },

        queryRadiusInto(center, radius, target, queryOptions): Entity[] {
            return fillCandidates(center, radius, target, queryOptions, true);
        },

        nearest(
            center: Point2D,
            maxRadius: number,
            queryOptions?: SpatialQueryOptions,
        ): Entity | undefined {
            let best: Entity | undefined;
            let bestDistance = Number.POSITIVE_INFINITY;

            for (const candidate of matchingEntities(center, maxRadius, queryOptions)) {
                if (candidate.distance < bestDistance) {
                    best = candidate.entity;
                    bestDistance = candidate.distance;
                }
            }

            return best;
        },

        anyInRadius(
            center: Point2D,
            radius: number,
            queryOptions?: SpatialQueryOptions,
        ): boolean {
            for (const _candidate of matchingEntities(center, radius, queryOptions)) {
                return true;
            }

            return false;
        },
    };
}

function assertPositiveFinite(value: number, name: string): void {
    if (!Number.isFinite(value) || value <= 0) {
        throw new RangeError(`${name} must be a positive finite number.`);
    }
}

function validateRadius(value: number, name: string): void {
    if (!Number.isFinite(value) || value < 0) {
        throw new RangeError(`${name} must be a non-negative finite number.`);
    }
}

function validatePoint(value: Point2D, name: string): void {
    if (
        typeof value !== 'object' ||
        value === null ||
        typeof value.x !== 'number' ||
        typeof value.y !== 'number'
    ) {
        throw new TypeError(`${name} must contain finite x and y coordinates.`);
    }

    validateCoordinates(value.x, value.y, name);
}

function validateCoordinates(x: number, y: number, name: string): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
        throw new TypeError(`${name} must contain finite x and y coordinates.`);
    }
}

function toCellCoordinate(value: number, cellSize: number): number {
    const cell = Math.floor(value / cellSize);

    if (
        !Number.isSafeInteger(cell) ||
        cell < -MAX_CELL_COORDINATE ||
        cell > MAX_CELL_COORDINATE
    ) {
        throw new RangeError('Spatial cell coordinate exceeds the safe integer range.');
    }

    return cell;
}

function gidKey(gid: EntityGID): string {
    return `${gid.epoch}:${gid.id}:${gid.generation}`;
}

function sameGid(left: EntityGID, right: EntityGID): boolean {
    return (
        left.world === right.world &&
        left.epoch === right.epoch &&
        left.id === right.id &&
        left.generation === right.generation
    );
}
