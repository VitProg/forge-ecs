import type {
    CodecContext,
    DescriptorBase,
    EntityGID,
    RelationDef,
} from './descriptors.js';
import type { EntityTypeDef } from './query-filters.js';
import type { Entity } from './entity.js';
import type { Query } from './query.js';
import type { NumericSchema, NumericSlots } from './numeric.js';
import type { RelationScanCursor } from './world-types.js';

export interface RelationScanPosition {
    readonly definition: RelationDef;
    readonly entity: Entity;
    readonly direction: 'outgoing' | 'incoming';
    readonly version: number;
    readonly iterator: Iterator<number | EntityGID>;
    remaining: number;
}
export interface ValueSlots {
    has(id: number): boolean;

    get(id: number): unknown;

    set(id: number, value: unknown): void;

    delete(id: number): unknown;

    keys(): IterableIterator<number>;

    clear(): void;
}

export interface Store {
    readonly def: EntityTypeDef;

    bits: Uint32Array;

    readonly values: ValueSlots;

    readonly index: number;

    readonly numeric?: NumericSlots<NumericSchema>;

    readonly deletePayload: boolean;

    create(): unknown;

    copy(value: unknown): unknown;

    add(value: unknown): void;

    remove(value: unknown): void;

    write(value: unknown, ctx: CodecContext): unknown;

    read(value: unknown, ctx: CodecContext): unknown;

    observe(value: unknown): void;
}

export interface QueryCache {
    readonly version: number;

    readonly entities: Entity[];

    readonly ids: Uint32Array;

    data?: unknown[][];

    columns?: unknown[];
}

export interface QueryBinding {
    required: readonly Store[];

    excluded: readonly Store[];

    components: readonly Store[];

    cache?: QueryCache | undefined;

    query?: Query | undefined;

    expression?: BoundFilter | undefined;
}

export interface BoundFilter {
    readonly key: string;

    word(index: number): number;

    test(entity: Entity): boolean;
}

export interface ResourceEntry {
    readonly def: DescriptorBase;

    value: unknown;

    readonly owned: boolean;

    remove(): void;

    write(ctx: CodecContext): unknown;

    read(value: unknown, ctx: CodecContext): unknown;

    replace(value: unknown): void;
}

/** Indexed storage without a Map lookup on each component read. */
export class IdStore {
    private readonly slots: unknown[] = [];

    has(id: number): boolean {
        return this.slots[id] !== undefined;
    }

    get(id: number): unknown {
        return this.slots[id];
    }

    set(id: number, value: unknown): void {
        this.slots[id] = value;
    }

    delete(id: number): void {
        this.slots[id] = undefined;
    }

    clear(): void {
        this.slots.length = 0;
    }

    *keys(): IterableIterator<number> {
        for (let id = 0; id < this.slots.length; id++) {
            if (this.has(id)) {
                yield id;
            }
        }
    }
}
