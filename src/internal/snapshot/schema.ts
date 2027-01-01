/** JSON entry stored for a stable-ID component or resource. */
export interface SavedEntry {
    type: string;

    value: unknown;
}

/** Entity payload used by the version-one world snapshot format. */
export interface SavedEntity {
    id: number;

    generation: number;

    values: SavedEntry[];
}

/** Version-one persisted world envelope. */
export interface Snapshot {
    version: 1;

    generations: number[];

    entities: SavedEntity[];

    state: unknown;

    resources: SavedEntry[];
}

export const MAX_GENERATION = 0xffffffff;

/** Returns whether a value is a non-array object record. */
export function record(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Returns whether a value is a safe non-negative integer. */
export function integer(value: unknown): value is number {
    return Number.isSafeInteger(value) && (value as number) >= 0;
}
