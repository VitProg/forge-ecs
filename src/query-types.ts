import type { ComponentDef } from './descriptors.js';
import type { NumericSchema, QueryNumericColumns } from './numeric.js';
import type {
    EntityTypeDef,
    LogicalFilter,
    PresenceFilter,
    QueryFilter,
} from './query-filters.js';

export type OnlyComponents<T extends readonly EntityTypeDef[]> =
    number extends T['length']
        ? Extract<T[number], { readonly kind: 'component' }>[]
        : T extends readonly [
                infer H extends EntityTypeDef,
                ...infer R extends readonly EntityTypeDef[],
            ]
          ? H extends { readonly kind: 'component' }
              ? [H, ...OnlyComponents<R>]
              : OnlyComponents<R>
          : [];

export type SelectedComponents<F extends readonly QueryFilter[]> =
    number extends F['length']
        ? readonly EntityTypeDef[]
        : F extends readonly [
                infer H extends QueryFilter,
                ...infer R extends readonly QueryFilter[],
            ]
          ? H extends PresenceFilter<infer T, 'all'>
              ? [...OnlyComponents<T>, ...SelectedComponents<R>]
              : H extends LogicalFilter<infer Children, 'and'>
                ? [...SelectedComponents<Children>, ...SelectedComponents<R>]
                : SelectedComponents<R>
          : [];

export type ComponentValues<T extends readonly EntityTypeDef[]> = {
    -readonly [K in keyof T]: T[K] extends ComponentDef<infer V> ? V : never;
};

export type ColumnValues<T extends readonly EntityTypeDef[], Scope> = {
    -readonly [K in keyof T]: T[K] extends {
        readonly numeric: infer S extends NumericSchema;
    }
        ? QueryNumericColumns<S, Scope>
        : never;
};

export type AllNumeric<T extends readonly EntityTypeDef[]> = T extends readonly []
    ? false
    : Exclude<T[number], { readonly numeric: NumericSchema }> extends never
      ? true
      : false;
