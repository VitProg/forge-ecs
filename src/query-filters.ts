import type {
    ComponentDef,
    DescriptorBase,
    EntityGID,
    RelationDef,
} from './descriptors.js';
import type { Entity } from './entity.js';

/** A type whose presence can be checked on an entity. */
export type EntityTypeDef = DescriptorBase & {
    readonly kind: 'component' | 'tag' | 'multi' | 'relation';
};
/** Shared component token preserves the concrete generic when inferring the SetMany tuple. */
export type ComponentToken = DescriptorBase & {
    readonly kind: 'component';
    readonly create: () => object;
};
/** Does not distribute union descriptors; the caller must first narrow to a concrete token. */
export type ComponentData<D> = [D] extends [ComponentDef<infer V>] ? V : never;

export type ComponentEntries<D extends readonly ComponentToken[]> = {
    [K in keyof D]: readonly [D[K], NoInfer<ComponentData<D[K]>>];
};

export type EntityRef = Entity | EntityGID;

export type EntityPredicate = (entity: Entity) => boolean;

export interface GraphSearchOptions {
    readonly maxDepth?: number;

    readonly includeStart?: boolean;
}

export interface TraverseOptions extends GraphSearchOptions {
    readonly direction?: 'outgoing' | 'incoming';
}

export interface PresenceFilter<
    T extends readonly EntityTypeDef[] = readonly EntityTypeDef[],
    M extends 'all' | 'none' | 'any' = 'all' | 'none' | 'any',
> {
    readonly mode: M;

    readonly types: T;
}

export interface LogicalFilter<
    F extends readonly QueryFilter[] = readonly QueryFilter[],
    M extends 'and' | 'or' = 'and' | 'or',
> {
    readonly mode: M;

    readonly filters: F;
}

export interface NotFilter {
    readonly mode: 'not';

    readonly filter: QueryFilter;
}

export interface RelationFilter {
    readonly mode: 'related-to' | 'related-from' | 'reachable-to' | 'reachable-from';

    readonly relation: RelationDef;

    readonly target: EntityRef;

    readonly options: GraphSearchOptions;
}

export interface NeighborFilter {
    readonly mode: 'with-target' | 'with-source';

    readonly relation: RelationDef;

    readonly filters: readonly QueryFilter[];
}

export type QueryFilter =
    PresenceFilter | LogicalFilter | NotFilter | RelationFilter | NeighborFilter;

/** All listed types; empty All is true. */
export function all<const T extends readonly EntityTypeDef[]>(
    ...types: T
): PresenceFilter<T, 'all'> {
    return Object.freeze({ mode: 'all', types: Object.freeze(types) });
}
/** None of the listed types; empty None is true. */
export function none<const T extends readonly EntityTypeDef[]>(
    ...types: T
): PresenceFilter<T, 'none'> {
    return Object.freeze({ mode: 'none', types: Object.freeze(types) });
}
/** At least one type; empty Any is false. */
export function any<const T extends readonly EntityTypeDef[]>(
    ...types: T
): PresenceFilter<T, 'any'> {
    return Object.freeze({ mode: 'any', types: Object.freeze(types) });
}
/** Conjunction of filters; preserves required All components in the callback. */
export function and<const F extends readonly QueryFilter[]>(
    ...filters: F
): LogicalFilter<F, 'and'> {
    return Object.freeze({ mode: 'and', filters: Object.freeze(filters) });
}
/** Disjunction without duplicate entities; empty Or is false. */
export function or<const F extends readonly QueryFilter[]>(
    ...filters: F
): LogicalFilter<F, 'or'> {
    return Object.freeze({ mode: 'or', filters: Object.freeze(filters) });
}
/** Negation over live entities in the current world. */
export function not(filter: QueryFilter): NotFilter {
    return Object.freeze({ mode: 'not', filter });
}

function relationFilter(
    mode: RelationFilter['mode'],
    relation: RelationDef,
    target: EntityRef,
    options: GraphSearchOptions = {},
): RelationFilter {
    return Object.freeze({
        mode,
        relation,
        target,
        options: Object.freeze({ ...options }),
    });
}
/** A direct outgoing edge to target exists. */
export function relatedTo(relation: RelationDef, target: EntityRef): RelationFilter {
    return relationFilter('related-to', relation, target);
}
/** A direct incoming edge from source exists. */
export function relatedFrom(relation: RelationDef, source: EntityRef): RelationFilter {
    return relationFilter('related-from', relation, source);
}
/** An outgoing path to target exists; includeStart allows a zero-length path. */
export function reachableTo(
    relation: RelationDef,
    target: EntityRef,
    options?: GraphSearchOptions,
): RelationFilter {
    return relationFilter('reachable-to', relation, target, options);
}
/** An outgoing path from source to the selected entity exists. */
export function reachableFrom(
    relation: RelationDef,
    source: EntityRef,
    options?: GraphSearchOptions,
): RelationFilter {
    return relationFilter('reachable-from', relation, source, options);
}
/** At least one immediate target satisfies all filters. */
export function withTarget(
    relation: RelationDef,
    ...filters: readonly QueryFilter[]
): NeighborFilter {
    return Object.freeze({
        mode: 'with-target',
        relation,
        filters: Object.freeze(filters),
    });
}
/** At least one immediate source satisfies all filters. */
export function withSource(
    relation: RelationDef,
    ...filters: readonly QueryFilter[]
): NeighborFilter {
    return Object.freeze({
        mode: 'with-source',
        relation,
        filters: Object.freeze(filters),
    });
}
