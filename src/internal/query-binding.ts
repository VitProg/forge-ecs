import type { EntityTypeDef } from '../query-filters.js';
import type { PresenceFilter, QueryFilter } from '../query-filters.js';
import type { BoundFilter, QueryBinding, Store } from '../world-internal.js';

export interface PreparedQueryBinding {
    readonly key: string;
    createBinding(): QueryBinding;
}

/** Prepares a stable key and builds the binding lazily after checking the World cache. */
export function prepareQueryBinding(
    filters: readonly QueryFilter[],
    getStore: (def: EntityTypeDef) => Store,
    compileFilter: (filter: QueryFilter) => BoundFilter,
): PreparedQueryBinding {
    const simple = filters.every((filter) => {
        return filter.mode === 'all' || filter.mode === 'none';
    });

    if (!simple) {
        const expression = compileFilter({ mode: 'and', filters });

        return {
            key: expression.key,
            createBinding: () => {
                const components: Store[] = [];
                const collect = (filter: QueryFilter): void => {
                    if (filter.mode === 'all') {
                        for (const def of filter.types) {
                            if (def.kind === 'component') {
                                components.push(getStore(def));
                            }
                        }
                    } else if (filter.mode === 'and') {
                        for (const child of filter.filters) {
                            collect(child);
                        }
                    }
                };

                for (const filter of filters) {
                    collect(filter);
                }

                return {
                    required: [],
                    excluded: [],
                    components,
                    expression,
                };
            },
        };
    }

    const flatFilters = filters as readonly PresenceFilter[];
    const parts: string[] = [];

    for (const filter of flatFilters) {
        parts.push(filter.mode);

        for (const def of filter.types) {
            parts.push(String(getStore(def).index));
        }

        parts.push(';');
    }

    return {
        key: parts.join(':'),
        createBinding: () => {
            const required: Store[] = [];
            const excluded: Store[] = [];
            const components: Store[] = [];

            for (const filter of flatFilters) {
                for (const def of filter.types) {
                    const store = getStore(def);

                    if (filter.mode === 'all') {
                        required.push(store);

                        if (def.kind === 'component') {
                            components.push(store);
                        }
                    } else {
                        excluded.push(store);
                    }
                }
            }

            return { required, excluded, components };
        },
    };
}
