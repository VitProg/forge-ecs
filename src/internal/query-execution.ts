import type { Entity } from '../entity.js';
import type { QueryBinding, QueryCache, Store } from '../world-internal.js';
import type { EntityPredicate } from '../query-filters.js';
import type { EntityIds } from '../world-types.js';

/** Narrow world-owned ports required by query execution. */
export interface QueryExecutionHost {
    assertRunning(): void;

    structureVersion(): number;

    queryCache(binding: QueryBinding): QueryCache;

    matches(binding: QueryBinding, entity: Entity): boolean;

    testPredicate(predicate: EntityPredicate, entity: Entity): boolean;

    enterQuery(stable: boolean): void;

    leaveQuery(stable: boolean): void;
}

/** Executes an entity-plus-selected-components query without per-entity adapters. */
export function runEntityComponents(
    binding: QueryBinding,
    callback: (entity: Entity, ...values: unknown[]) => void,
    stable: boolean,
    predicate: EntityPredicate | undefined,
    host: QueryExecutionHost,
): void {
    host.assertRunning();
    const cache = host.queryCache(binding);
    const entries = cache.entities;
    const version = cache.version;
    const stores = binding.components;
    const arity = stores.length;
    const scratch: unknown[] = arity > 3 ? new Array(arity) : [];

    host.enterQuery(stable);

    try {
        for (let i = 0; i < entries.length; i++) {
            const entity = entries[i]!;

            if (
                predicate &&
                (!host.testPredicate(predicate, entity) || !host.matches(binding, entity))
            ) {
                continue;
            }

            if (
                !predicate &&
                version !== host.structureVersion() &&
                !host.matches(binding, entity)
            ) {
                continue;
            }

            if (arity === 0) {
                callback(entity);
            } else if (arity === 1) {
                callback(entity, stores[0]!.values.get(entity.id));
            } else if (arity === 2) {
                callback(
                    entity,
                    stores[0]!.values.get(entity.id),
                    stores[1]!.values.get(entity.id),
                );
            } else if (arity === 3) {
                callback(
                    entity,
                    stores[0]!.values.get(entity.id),
                    stores[1]!.values.get(entity.id),
                    stores[2]!.values.get(entity.id),
                );
            } else {
                for (let j = 0; j < arity; j++) {
                    scratch[j] = stores[j]!.values.get(entity.id);
                }

                callback(entity, ...scratch);
            }
        }
    } finally {
        host.leaveQuery(stable);
    }
}

/** Executes entity or selected-component queries with the original snapshot semantics. */
export function runQuery(
    binding: QueryBinding,
    callback: ((entity: Entity) => void) | ((...values: unknown[]) => void),
    stable: boolean,
    includeEntity: boolean,
    predicate: EntityPredicate | undefined,
    host: QueryExecutionHost,
): void {
    host.assertRunning();

    const cache = host.queryCache(binding);
    const entries = cache.entities;
    const dataMode = !includeEntity;
    const stores = binding.components;
    const arity = stores.length;

    if (predicate) {
        host.enterQuery(stable);

        try {
            const visitEntity = callback as (entity: Entity) => void;
            const visitValues = callback as (...values: unknown[]) => void;
            const scratch: unknown[] = arity > 3 ? new Array(arity) : [];

            for (const entity of entries) {
                if (
                    !host.testPredicate(predicate, entity) ||
                    !host.matches(binding, entity)
                ) {
                    continue;
                }

                if (!dataMode) {
                    visitEntity(entity);
                } else if (arity === 0) {
                    visitValues();
                } else if (arity === 1) {
                    visitValues(stores[0]!.values.get(entity.id));
                } else if (arity === 2) {
                    visitValues(
                        stores[0]!.values.get(entity.id),
                        stores[1]!.values.get(entity.id),
                    );
                } else if (arity === 3) {
                    visitValues(
                        stores[0]!.values.get(entity.id),
                        stores[1]!.values.get(entity.id),
                        stores[2]!.values.get(entity.id),
                    );
                } else {
                    for (let j = 0; j < arity; j++) {
                        scratch[j] = stores[j]!.values.get(entity.id);
                    }

                    visitValues(...scratch);
                }
            }
        } finally {
            host.leaveQuery(stable);
        }

        return;
    }

    const version = cache.version;
    let data = cache.data;

    if (dataMode && !data) {
        data = binding.components.map((store) => {
            return entries.map((entity) => {
                return store.values.get(entity.id);
            });
        });
        cache.data = data;
    }

    host.enterQuery(stable);

    try {
        if (!dataMode) {
            const visit = callback as (entity: Entity) => void;

            for (let i = 0; i < entries.length; i++) {
                const entity = entries[i]!;

                if (
                    version === host.structureVersion() ||
                    host.matches(binding, entity)
                ) {
                    visit(entity);
                }
            }

            return;
        }

        const visit = callback as (...values: unknown[]) => void;
        const a = data![0];
        const b = data![1];
        const c = data![2];

        if (stable) {
            if (arity === 1) {
                for (let i = 0; i < entries.length; i++) {
                    visit(a![i]);
                }
            } else if (arity === 2) {
                for (let i = 0; i < entries.length; i++) {
                    visit(a![i], b![i]);
                }
            } else if (arity === 3) {
                for (let i = 0; i < entries.length; i++) {
                    visit(a![i], b![i], c![i]);
                }
            } else if (arity === 0) {
                for (let i = 0; i < entries.length; i++) {
                    visit();
                }
            } else {
                const scratch = new Array<unknown>(arity);

                for (let i = 0; i < entries.length; i++) {
                    for (let j = 0; j < arity; j++) {
                        scratch[j] = data![j]![i];
                    }

                    visit(...scratch);
                }
            }

            return;
        }

        const scratch: unknown[] = arity > 3 ? new Array(arity) : [];

        for (let i = 0; i < entries.length; i++) {
            const entity = entries[i]!;
            const unchanged = version === host.structureVersion();

            if (!unchanged && !host.matches(binding, entity)) {
                continue;
            }

            if (arity === 1) {
                visit(unchanged ? a![i] : stores[0]!.values.get(entity.id));
            } else if (arity === 2) {
                visit(
                    unchanged ? a![i] : stores[0]!.values.get(entity.id),
                    unchanged ? b![i] : stores[1]!.values.get(entity.id),
                );
            } else if (arity === 3) {
                visit(
                    unchanged ? a![i] : stores[0]!.values.get(entity.id),
                    unchanged ? b![i] : stores[1]!.values.get(entity.id),
                    unchanged ? c![i] : stores[2]!.values.get(entity.id),
                );
            } else if (arity === 0) {
                visit();
            } else {
                for (let j = 0; j < arity; j++) {
                    scratch[j] = unchanged
                        ? data![j]![i]
                        : stores[j]!.values.get(entity.id);
                }

                visit(...scratch);
            }
        }
    } finally {
        host.leaveQuery(stable);
    }
}

/** Runs numeric column callbacks while keeping query mutation guards active. */
export function runColumns(
    binding: QueryBinding,
    callback: (ids: EntityIds, ...columns: unknown[]) => void,
    predicate: EntityPredicate | undefined,
    host: QueryExecutionHost,
): void {
    host.assertRunning();

    if (
        !binding.components.length ||
        binding.components.some((store) => {
            return !store.numeric;
        })
    ) {
        throw new Error('ForColumns requires nonempty numeric component selection');
    }

    const cache = host.queryCache(binding);
    const columns = (cache.columns ??= binding.components.map((store: Store) => {
        const source = store.numeric!.columns;
        const snapshot: Record<string, unknown> = {};

        for (const key of Object.keys(source)) {
            Object.defineProperty(snapshot, key, {
                value: source[key],
                enumerable: true,
            });
        }

        return Object.freeze(snapshot);
    }));

    host.enterQuery(true);

    try {
        let ids = cache.ids;

        if (predicate) {
            const selected = new Uint32Array(cache.entities.length);
            let length = 0;

            for (const entity of cache.entities) {
                if (host.testPredicate(predicate, entity)) {
                    selected[length++] = entity.id;
                }
            }

            ids = selected.slice(0, length);
        }

        callback(ids, ...columns);
    } finally {
        host.leaveQuery(true);
    }
}
