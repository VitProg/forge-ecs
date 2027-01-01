import type { EntityGID, EventDef, ResourceDef } from './descriptors.js';
import type { EntityTypeDef } from './query-filters.js';
import type { Entity } from './entity.js';
import type { ColumnIndex } from './numeric.js';
import type { StateDef } from './state.js';
import type { SystemRegistrationInfo } from './features.js';

/** Borrowed list of matching IDs does not expose mutating TypedArray methods. */
export interface EntityIds extends Iterable<number> {
    readonly length: number;

    readonly [index: number]: number;
}

/** Cursor for a bounded scan of world slots. */
export interface EntityScanCursor {
    readonly offset: number;
    readonly version: number;
    readonly world: symbol;
}

/** Limits for page size and the number of slots inspected. */
export interface EntityScanOptions {
    readonly cursor?: EntityScanCursor;
    readonly limit?: number;
    readonly maxVisited?: number;
}

/** A page read without creating a query. */
export interface EntityScanResult {
    readonly entities: readonly Entity[];
    readonly nextCursor: EntityScanCursor | null;
    readonly visited: number;
    readonly structuralVersion: number;
    readonly complete: boolean;
}

declare const relationScanCursorBrand: unique symbol;

/** Opaque, single-use cursor for relation traversal. */
export interface RelationScanCursor {
    readonly [relationScanCursorBrand]: true;
}

/** Limits for scanning outgoing or incoming relations. */
export interface RelationScanOptions {
    readonly direction?: 'outgoing' | 'incoming';
    readonly cursor?: RelationScanCursor;
    readonly limit?: number;
    readonly maxVisited?: number;
}

/** A page of neighboring GIDs and the traversal state. */
export interface RelationScanResult {
    readonly targets: readonly EntityGID[];
    readonly nextCursor: RelationScanCursor | null;
    readonly visited: number;
    readonly structuralVersion: number;
    readonly complete: boolean;
}

/** Confirmed matching indices for a specific ForColumns callback. */
export interface QueryEntityIds<Scope> extends EntityIds {
    readonly [index: number]: ColumnIndex<Scope>;

    [Symbol.iterator](): IterableIterator<ColumnIndex<Scope>, undefined, unknown>;
}

/** A snapshot of definitions available in a particular world. */
export interface WorldCatalog {
    readonly descriptors: readonly EntityTypeDef[];
    readonly resources: readonly ResourceDef<any>[];
    readonly events: readonly EventDef<any>[];
    readonly states: readonly StateDef<any, any, any, any>[];
    readonly systems: readonly SystemRegistrationInfo[];
}
