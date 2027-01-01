import type { NumericSchema } from './numeric.js';

let nextRuntimeType = 0;

/** Opaque reference: world identity and epoch prevent slot reuse. */
export interface EntityGID {
    readonly world: symbol;

    readonly epoch: number;

    readonly id: number;

    readonly generation: number;
}

/** Optional names are for debugging; stableId is used only by the save format. */
export interface DescriptorOptions {
    readonly name?: string;

    readonly description?: string;

    readonly stableId?: string;
}

export type DescriptorKind =
    'component' | 'tag' | 'multi' | 'relation' | 'event' | 'resource';
/** Shared untyped key for internal heterogeneous tables. */
export interface DescriptorBase extends DescriptorOptions {
    readonly key: symbol;

    readonly kind: DescriptorKind;
    /** Internal fast index; identity by token is still checked by the world. */
    readonly runtimeId?: number;
}
/** The codec context restores references into the current world instance. */
export interface CodecContext {
    encodeGid(value: EntityGID): unknown;

    decodeGid(value: unknown): EntityGID;
}
/** Explicit validating codec for nontrivial data and external JSON. */
export interface Codec<T> {
    write(value: T, context: CodecContext): unknown;

    read(value: unknown, context: CodecContext): T;
}
/** Lifecycle and ownership of nested data are defined by the descriptor, not by a deep-clone heuristic. */
export interface ValueOptions<T> extends DescriptorOptions {
    /** Optional diagnostic formatter. It is never used by simulation or serialization. */
    readonly toString?: (value: T) => string;

    readonly clone?: (value: T) => T;

    readonly onAdd?: (value: T) => void;

    readonly onDelete?: (value: T) => void;

    readonly codec?: Codec<T>;
}
/** Invariant token prevents Set from widening T through an incorrect second argument. */
export interface ValueDef<T> extends DescriptorBase, ValueOptions<T> {
    readonly type: (value: T) => T;
}

export interface ComponentDef<T extends object> extends ValueDef<T> {
    readonly kind: 'component';

    readonly create: () => T;

    readonly numeric?: NumericSchema;
}

export interface MultiDef<T extends object> extends ValueDef<T> {
    readonly kind: 'multi';

    readonly create: () => T;
}

export interface TagDef extends DescriptorBase {
    readonly kind: 'tag';
}

export interface EventDef<T> extends ValueDef<T> {
    readonly kind: 'event';
}

export interface ResourceDef<T> extends ValueDef<T> {
    readonly kind: 'resource';
}

export interface RelationOptions extends DescriptorOptions {
    readonly many?: boolean;

    readonly onTargetDelete?: 'remove' | 'destroy-source';
}

export interface RelationDef extends DescriptorBase, RelationOptions {
    readonly kind: 'relation';
}

/** Creates a unique component descriptor and infers the factory type. */
export function component<T extends object>(
    create: () => T,
    options: ValueOptions<T> = {},
): ComponentDef<T> {
    return Object.freeze({
        ...options,
        kind: 'component',
        key: Symbol(options.name),
        runtimeId: nextRuntimeType++,
        create,
        type: (v: T) => {
            return v;
        },
    });
}
/** Creates a descriptor for repeatable entity records. */
export function multiComponent<T extends object>(
    create: () => T,
    options: ValueOptions<T> = {},
): MultiDef<T> {
    return Object.freeze({
        ...options,
        kind: 'multi',
        key: Symbol(options.name),
        runtimeId: nextRuntimeType++,
        create,
        type: (v: T) => {
            return v;
        },
    });
}
/** Creates a unique data-free tag. */
export function tag(options: DescriptorOptions = {}): TagDef {
    return Object.freeze({
        ...options,
        kind: 'tag',
        key: Symbol(options.name),
        runtimeId: nextRuntimeType++,
    });
}
/** Creates a typed channel; no access string is required. */
export function event<T>(options: ValueOptions<T> = {}): EventDef<T> {
    return Object.freeze({
        ...options,
        kind: 'event',
        key: Symbol(options.name),
        runtimeId: nextRuntimeType++,
        type: (v: T) => {
            return v;
        },
    });
}
/** Creates a typed key for a service, resource, or state alias. */
export function resource<T>(options: ValueOptions<T> = {}): ResourceDef<T> {
    return Object.freeze({
        ...options,
        kind: 'resource',
        key: Symbol(options.name),
        runtimeId: nextRuntimeType++,
        type: (v: T) => {
            return v;
        },
    });
}
/** Single/many relation stores only validated GIDs. */
export function relation(options: RelationOptions = {}): RelationDef {
    return Object.freeze({
        ...options,
        kind: 'relation',
        key: Symbol(options.name),
        runtimeId: nextRuntimeType++,
    });
}
