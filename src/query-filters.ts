import type {
    ComponentDef,
    DescriptorBase,
    EntityGID,
    RelationDef,
} from './descriptors.js';
import type { Entity } from './world.js';

/** Тип, наличие которого можно проверить у сущности. */
export type EntityTypeDef = DescriptorBase & {
    readonly kind: 'component' | 'tag' | 'multi' | 'relation';
};
/** Общий component token сохраняет concrete generic при выводе tuple SetMany. */
export type ComponentToken = DescriptorBase & {
    readonly kind: 'component';
    readonly create: () => object;
};
/** Не распределяет union descriptors: caller сначала сужает конкретный token. */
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

/** Все перечисленные типы; пустой All истинен. */
export function all<const T extends readonly EntityTypeDef[]>(
    ...types: T
): PresenceFilter<T, 'all'> {
    return Object.freeze({ mode: 'all', types: Object.freeze(types) });
}
/** Ни одного перечисленного типа; пустой None истинен. */
export function none<const T extends readonly EntityTypeDef[]>(
    ...types: T
): PresenceFilter<T, 'none'> {
    return Object.freeze({ mode: 'none', types: Object.freeze(types) });
}
/** Хотя бы один тип; пустой Any ложен. */
export function any<const T extends readonly EntityTypeDef[]>(
    ...types: T
): PresenceFilter<T, 'any'> {
    return Object.freeze({ mode: 'any', types: Object.freeze(types) });
}
/** Конъюнкция фильтров; сохраняет обязательные All-компоненты callback. */
export function and<const F extends readonly QueryFilter[]>(
    ...filters: F
): LogicalFilter<F, 'and'> {
    return Object.freeze({ mode: 'and', filters: Object.freeze(filters) });
}
/** Дизъюнкция без дублей entities; пустой Or ложен. */
export function or<const F extends readonly QueryFilter[]>(
    ...filters: F
): LogicalFilter<F, 'or'> {
    return Object.freeze({ mode: 'or', filters: Object.freeze(filters) });
}
/** Отрицание относительно живых сущностей текущего мира. */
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
/** Есть прямое исходящее ребро к target. */
export function relatedTo(relation: RelationDef, target: EntityRef): RelationFilter {
    return relationFilter('related-to', relation, target);
}
/** Есть прямое входящее ребро от source. */
export function relatedFrom(relation: RelationDef, source: EntityRef): RelationFilter {
    return relationFilter('related-from', relation, source);
}
/** Существует исходящий путь к target; includeStart разрешает путь длины ноль. */
export function reachableTo(
    relation: RelationDef,
    target: EntityRef,
    options?: GraphSearchOptions,
): RelationFilter {
    return relationFilter('reachable-to', relation, target, options);
}
/** Существует исходящий путь от source к выбранной сущности. */
export function reachableFrom(
    relation: RelationDef,
    source: EntityRef,
    options?: GraphSearchOptions,
): RelationFilter {
    return relationFilter('reachable-from', relation, source, options);
}
/** Хотя бы одна непосредственная цель удовлетворяет всем filters. */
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
/** Хотя бы один непосредственный источник удовлетворяет всем filters. */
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
