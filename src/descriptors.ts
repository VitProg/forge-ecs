import type { NumericSchema } from './numeric.js';

let nextRuntimeType = 0;

/** Непрозрачная ссылка: identity мира и epoch защищают от повторного использования слотов. */
export interface EntityGID {
    readonly world: symbol;

    readonly epoch: number;

    readonly id: number;

    readonly generation: number;
}

/** Необязательные имена служат отладке, stableId — только формату сохранения. */
export interface DescriptorOptions {
    readonly name?: string;

    readonly stableId?: string;
}

export type DescriptorKind =
    'component' | 'tag' | 'multi' | 'relation' | 'event' | 'resource';
/** Общий нетипизированный ключ внутренних heterogeneous-таблиц. */
export interface DescriptorBase extends DescriptorOptions {
    readonly key: symbol;

    readonly kind: DescriptorKind;
    /** Внутренний быстрый индекс; identity по token по-прежнему проверяется миром. */
    readonly runtimeId?: number;
}
/** Контекст кодека восстанавливает ссылки в текущий экземпляр мира. */
export interface CodecContext {
    encodeGid(value: EntityGID): unknown;

    decodeGid(value: unknown): EntityGID;
}
/** Явный валидирующий codec для нетривиальных данных и внешнего JSON. */
export interface Codec<T> {
    write(value: T, context: CodecContext): unknown;

    read(value: unknown, context: CodecContext): T;
}
/** Lifecycle и владение вложенными данными задаются descriptor, а не эвристикой deep clone. */
export interface ValueOptions<T> extends DescriptorOptions {
    readonly clone?: (value: T) => T;

    readonly onAdd?: (value: T) => void;

    readonly onDelete?: (value: T) => void;

    readonly codec?: Codec<T>;
}
/** Инвариантный token не позволяет Set расширить T неверным вторым аргументом. */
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

/** Создаёт уникальный descriptor компонента с выводом типа factory. */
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
/** Создаёт descriptor повторяемых записей сущности. */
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
/** Создаёт уникальный tag без данных. */
export function tag(options: DescriptorOptions = {}): TagDef {
    return Object.freeze({
        ...options,
        kind: 'tag',
        key: Symbol(options.name),
        runtimeId: nextRuntimeType++,
    });
}
/** Создаёт типизированный канал; строка для доступа не требуется. */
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
/** Создаёт типизированный ключ сервиса, ресурса или alias состояния. */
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
/** Single/many связь хранит только проверенные GID. */
export function relation(options: RelationOptions = {}): RelationDef {
    return Object.freeze({
        ...options,
        kind: 'relation',
        key: Symbol(options.name),
        runtimeId: nextRuntimeType++,
    });
}
