import { integer, MAX_GENERATION, record } from './schema.js';

/** Entity identity fields validated before descriptor codecs or world state are inspected. */
export interface SnapshotEntityHeader {
    readonly id: number;

    readonly generation: number;

    readonly values: readonly unknown[];
}

/** Snapshot envelope and entity identities validated before load preparation. */
export interface ValidatedSnapshotHeader {
    readonly generations: readonly number[];

    readonly entities: readonly SnapshotEntityHeader[];

    readonly entityGenerations: ReadonlyMap<number, number>;

    readonly state: unknown;

    readonly resources: readonly unknown[];
}

/** Validates the version-one envelope and entity identities in their existing error order. */
export function validateSnapshotHeader(raw: unknown): ValidatedSnapshotHeader {
    if (
        !record(raw) ||
        raw.version !== 1 ||
        !Array.isArray(raw.generations) ||
        !raw.generations.every((generation) => {
            return integer(generation) && generation <= MAX_GENERATION;
        }) ||
        !Array.isArray(raw.entities) ||
        !Array.isArray(raw.resources)
    ) {
        throw new Error('Invalid snapshot envelope');
    }

    const generations = raw.generations as number[];
    const entities: SnapshotEntityHeader[] = [];
    const entityGenerations = new Map<number, number>();

    for (const entity of raw.entities) {
        if (
            !record(entity) ||
            !integer(entity.id) ||
            !integer(entity.generation) ||
            entity.generation >= MAX_GENERATION ||
            entity.generation !== generations[entity.id] ||
            entityGenerations.has(entity.id) ||
            !Array.isArray(entity.values)
        ) {
            throw new Error('Invalid snapshot entity');
        }

        entityGenerations.set(entity.id, entity.generation);
        entities.push({
            id: entity.id,
            generation: entity.generation,
            values: entity.values,
        });
    }

    return {
        generations,
        entities,
        entityGenerations,
        state: raw.state,
        resources: raw.resources,
    };
}
