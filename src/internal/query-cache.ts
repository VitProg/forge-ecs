import type { Entity } from '../entity.js';
import type { QueryBinding, QueryCache } from '../world-internal.js';

export function buildQueryCache(
    binding: QueryBinding,
    version: number,
    entityCount: number,
    getEntity: (id: number) => Entity | undefined,
): QueryCache {
    const entities: Entity[] = [];
    const ids: number[] = [];
    const required = binding.required;
    const excluded = binding.excluded;
    const words = Math.ceil(entityCount / 32);

    for (let word = 0; word < words; word++) {
        let bits = binding.expression ? binding.expression.word(word) : 0xffffffff;

        for (let j = 0; j < required.length; j++) {
            bits &= required[j]!.bits[word] ?? 0;
        }

        for (let j = 0; j < excluded.length; j++) {
            bits &= ~(excluded[j]!.bits[word] ?? 0);
        }

        while (bits !== 0) {
            const bit = 31 - Math.clz32(bits & -bits);
            const id = word * 32 + bit;
            const entity = getEntity(id);

            if (entity) {
                entities.push(entity);
                ids.push(id);
            }

            bits &= bits - 1;
        }
    }

    const cache: QueryCache = {
        version,
        entities,
        ids: Uint32Array.from(ids),
    };

    binding.cache = cache;

    return cache;
}

export function matchesQueryBinding(
    binding: QueryBinding,
    entity: Entity,
    isAlive: (entity: Entity) => boolean,
): boolean {
    if (!isAlive(entity)) {
        return false;
    }

    if (binding.expression) {
        return binding.expression.test(entity);
    }

    const word = entity.id >>> 5;
    const bit = 1 << (entity.id & 31);

    for (let i = 0; i < binding.required.length; i++) {
        if (((binding.required[i]!.bits[word] ?? 0) & bit) === 0) {
            return false;
        }
    }

    for (let i = 0; i < binding.excluded.length; i++) {
        if (((binding.excluded[i]!.bits[word] ?? 0) & bit) !== 0) {
            return false;
        }
    }

    return true;
}
