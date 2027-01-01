import type { EntityGID, RelationDef } from '../descriptors.js';
import { Entity } from '../entity.js';
import type { QueryFilter } from '../query-filters.js';
import type { BoundFilter, Store } from '../world-internal.js';
import type { EntityTypeDef } from '../query-filters.js';
import { normalizeGraphOptions, traverseGraph } from './graph-traversal.js';

export interface QueryFilterCompilerHost {
    readonly identity: symbol;
    getStore(def: EntityTypeDef): Store;
    getEntity(id: number): Entity | undefined;
    getEntityCount(): number;
    resolve(gid: EntityGID): Entity | undefined;
    getStructureVersion(): number;
    neighbors(
        def: RelationDef,
        entity: Entity,
        direction: 'outgoing' | 'incoming',
    ): readonly Entity[];
}

export function compileQueryFilter(
    filter: QueryFilter,
    host: QueryFilterCompilerHost,
): BoundFilter {
    const bound = (key: string, word: (index: number) => number): BoundFilter => {
        return {
            key,
            word,
            test: (entity) => {
                return (word(entity.id >>> 5) & (1 << (entity.id & 31))) !== 0;
            },
        };
    };

    if (filter.mode === 'all' || filter.mode === 'none' || filter.mode === 'any') {
        const stores = filter.types.map((def) => {
            return host.getStore(def);
        });
        const mode = filter.mode;

        return bound(
            `${mode}[${stores
                .map((store) => {
                    return store.index;
                })
                .join(',')}]`,
            (index) => {
                let bits = mode === 'any' ? 0 : -1;

                for (const store of stores) {
                    const value = store.bits[index] ?? 0;

                    if (mode === 'any') {
                        bits |= value;
                    } else {
                        bits &= mode === 'none' ? ~value : value;
                    }
                }

                return bits;
            },
        );
    }

    if (filter.mode === 'and' || filter.mode === 'or') {
        const children = filter.filters.map((child) => {
            return compileQueryFilter(child, host);
        });
        const mode = filter.mode;

        return bound(
            `${mode}(${children
                .map((child) => {
                    return child.key;
                })
                .join(';')})`,
            (index) => {
                let bits = mode === 'and' ? -1 : 0;

                for (const child of children) {
                    if (mode === 'and') {
                        bits &= child.word(index);
                    } else {
                        bits |= child.word(index);
                    }
                }

                return bits;
            },
        );
    }

    if (filter.mode === 'not') {
        const child = compileQueryFilter(filter.filter, host);

        return bound(`not(${child.key})`, (index) => {
            return ~child.word(index);
        });
    }

    if (!('relation' in filter) || filter.relation.kind !== 'relation') {
        throw new TypeError('Invalid query filter');
    }

    const relation = filter.relation;
    const store = host.getStore(relation);

    if (filter.mode === 'with-target' || filter.mode === 'with-source') {
        const children = filter.filters.map((child) => {
            return compileQueryFilter(child, host);
        });
        const direction = filter.mode === 'with-target' ? 'outgoing' : 'incoming';

        return bound(
            `${filter.mode}:${store.index}(${children
                .map((child) => {
                    return child.key;
                })
                .join(';')})`,
            (index) => {
                let bits = 0;

                for (let bit = 0; bit < 32; bit++) {
                    const entity = host.getEntity(index * 32 + bit);

                    if (
                        entity &&
                        host.neighbors(relation, entity, direction)
                            .some((next) => {
                                return children.every((child) => {
                                    return child.test(next);
                                });
                            })
                    ) {
                        bits |= 1 << bit;
                    }
                }

                return bits;
            },
        );
    }

    if (!('target' in filter)) {
        throw new TypeError('Invalid relation filter');
    }

    const gid = filter.target instanceof Entity ? filter.target.gid : filter.target;

    if (gid.world !== host.identity) {
        throw new Error('Foreign graph query endpoint');
    }

    const direct = filter.mode === 'related-to' || filter.mode === 'related-from';
    const config = normalizeGraphOptions(filter.options);
    const maxDepth = direct ? 1 : config.maxDepth;
    const direction =
        filter.mode === 'related-to' || filter.mode === 'reachable-to'
            ? 'incoming'
            : 'outgoing';
    let version = -1;
    let bits = new Uint32Array(0);
    const refresh = (): void => {
        const currentVersion = host.getStructureVersion();

        if (version === currentVersion) {
            return;
        }

        bits = new Uint32Array(Math.ceil(host.getEntityCount() / 32));

        const root = host.resolve(gid);

        if (root) {
            for (const entity of traverseGraph(
                root,
                direction,
                maxDepth,
                !direct && config.includeStart,
                (current, nextDirection) => {
                    return host.neighbors(relation, current, nextDirection);
                },
                true,
            )) {
                bits[entity.id >>> 5]! |= 1 << (entity.id & 31);
            }
        }

        version = currentVersion;
    };

    return bound(
        `${filter.mode}:${store.index}:${gid.epoch}:${gid.id}:${gid.generation}:${maxDepth}:${!direct && config.includeStart}`,
        (index) => {
            refresh();

            return bits[index] ?? 0;
        },
    );
}
