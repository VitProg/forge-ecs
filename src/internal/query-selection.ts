import type { Entity } from '../entity.js';
import type { EntityPredicate, EntityRef } from '../query-filters.js';
import type { QueryBinding, QueryCache } from '../world-internal.js';

/** World-owned operations needed by query selection and mutation terminals. */
export interface QuerySelectionHost {
    assertRunning(): void;

    assertMutable(): void;

    epoch(): number;

    queryCache(binding: QueryBinding): QueryCache;

    matches(binding: QueryBinding, entity: Entity): boolean;

    testPredicate(predicate: EntityPredicate, entity: Entity): boolean;

    resolveEntity(ref: EntityRef, staleAllowed: boolean): Entity | undefined;

    runQuery(
        binding: QueryBinding,
        callback: (entity: Entity) => void,
        dataMode: boolean,
        stable: boolean,
        predicate?: EntityPredicate,
    ): void;
}

/** Lazy query iterator. Its cache and epoch snapshot begin on the first next call. */
export function* iterateQuery(
    binding: QueryBinding,
    predicate: EntityPredicate | undefined,
    host: QuerySelectionHost,
): IterableIterator<Entity, undefined, unknown> {
    host.assertRunning();

    const entries = host.queryCache(binding).entities;
    const epoch = host.epoch();

    for (const entity of entries) {
        host.assertRunning();

        if (host.epoch() !== epoch) {
            throw new Error('Iterator invalidated by world reset/load');
        }

        if (!host.matches(binding, entity)) {
            continue;
        }

        if (predicate && !host.testPredicate(predicate, entity)) {
            continue;
        }

        yield entity;

        host.assertRunning();

        if (host.epoch() !== epoch) {
            throw new Error('Iterator invalidated by world reset/load');
        }
    }
}

/** Selects cached query entities or applies a short-circuiting predicate terminal. */
export function selectQuery(
    binding: QueryBinding,
    predicate: EntityPredicate | undefined,
    limit: number,
    countOnly: boolean,
    host: QuerySelectionHost,
): readonly Entity[] | number {
    host.assertRunning();

    const cache = host.queryCache(binding);

    if (!predicate) {
        return countOnly
            ? Math.min(cache.entities.length, limit)
            : cache.entities.slice(0, limit);
    }

    const result: Entity[] = [];
    let count = 0;

    for (const entity of cache.entities) {
        if (host.testPredicate(predicate, entity)) {
            count++;

            if (!countOnly) {
                result.push(entity);
            }

            if (count >= limit) {
                break;
            }
        }
    }

    return countOnly ? count : result;
}

/** Tests whether a resolved entity currently matches the query and its predicate. */
export function queryContains(
    binding: QueryBinding,
    ref: EntityRef,
    predicate: EntityPredicate | undefined,
    host: QuerySelectionHost,
): boolean {
    host.assertRunning();

    const entity = host.resolveEntity(ref, true);

    return (
        !!entity &&
        host.matches(binding, entity) &&
        (!predicate || host.testPredicate(predicate, entity))
    );
}

/** Applies a query batch while retaining cleanup aggregation and failure ordering. */
export function applyQuery(
    binding: QueryBinding,
    predicate: EntityPredicate | undefined,
    action: (entity: Entity) => unknown,
    continueCleanup: boolean,
    host: QuerySelectionHost,
): number {
    host.assertMutable();

    let count = 0;
    const errors: unknown[] = [];

    host.runQuery(
        binding,
        (entity: Entity) => {
            try {
                action(entity);
                count++;
            } catch (error) {
                if (!continueCleanup) {
                    throw error;
                }

                errors.push(error);
            }
        },
        false,
        false,
        predicate,
    );

    if (errors.length) {
        throw new AggregateError(errors, 'Query batch cleanup failed');
    }

    return count;
}
