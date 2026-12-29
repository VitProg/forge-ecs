import { event, resource } from './descriptors.js';
import type {
    Codec,
    CodecContext,
    DescriptorOptions,
    EventDef,
    ResourceDef,
} from './descriptors.js';

const takeBatch = Symbol('state.takeBatch');
const restoreData = Symbol('state.restoreData');

/** Минимальный host state-слоя; World реализует этот контракт без DI-container. */
export interface StateHost {
    sendEvent<T>(descriptor: EventDef<T>, value: NoInfer<T>): void;

    setResource<T>(descriptor: ResourceDef<T>, value: NoInfer<T>, owned?: boolean): void;

    deleteResource<T>(descriptor: ResourceDef<T>): void;
}

/** Отделённый от следующего кадра пакет detailed-изменений. */
export interface DetailedChangeBatch {
    /** Отправляет специализированные события вместо общего ChangedEvent. */
    send(host: StateHost): void;
    /** Очищает только этот отделённый пакет, не новые изменения узла. */
    clear(): void;
    /** Возвращает отделённые изменения при ошибке dispatch. */
    restore(): void;
}

interface PendingBatch {
    send(): void;

    commit(): void;

    rollback(): void;
}

/** Общий интерфейс узла; внутренние symbol-методы не служат mutable API потребителя. */
export interface StateNode {
    read(): object;

    hasChanges(): boolean;

    markChanged(sections: number): void;

    markAllDirty(): void;

    clearDirty(): void;

    dispose(): void;

    readonly debugVersion: number;

    readonly debugDirtyMask: number;

    [takeBatch](send: (dirty: number) => void, host: StateHost): PendingBatch | undefined;

    [restoreData](value: object): void;
}

type NumericKey<T> = { [K in keyof T]-?: T[K] extends number ? K : never }[keyof T];

/** Проверяет 32-битную маску, разрешая signed-представление старшего бита из C#. */
function mask32(value: number): number {
    if (!Number.isInteger(value) || value < -0x80000000 || value > 0xffffffff) {
        throw new RangeError('Dirty mask must fit 32 bits');
    }

    return value >>> 0;
}

/** Typed data, явные setters и накопление dirty-секций без Proxy и codegen. */
export abstract class StateBase<
    Dirty extends number,
    Data extends object,
> implements StateNode {
    private data: Data;

    private dirty = 0;

    private version = 0;

    private readonly all: number;

    /** Factory каждого descriptor должна создавать отдельный экземпляр state. */
    protected constructor(data: Data, all: Dirty) {
        this.data = data;
        this.all = mask32(all);
    }

    /** Представление shallow readonly; вложенные коллекции не замораживаются. */
    read(): Readonly<Data> {
        return this.data;
    }

    /** Явный mutable escape hatch; после изменения нужен MarkChanged. */
    mutable(): Data {
        return this.data;
    }

    /** Количество пометок изменений, не сбрасываемое вместе с dirty. */
    get debugVersion(): number {
        return this.version;
    }

    /** Текущие dirty-секции в unsigned-представлении. */
    get debugDirtyMask(): number {
        return this.dirty;
    }

    /** Есть ли изменения для следующего library barrier. */
    hasChanges(): boolean {
        return this.dirty !== 0;
    }

    /** Сбрасывает pending dirty; detailed-данные управляются своим batch-hook. */
    clearDirty(): void {
        this.dirty = 0;
    }

    /** Помечает все объявленные секции. */
    markAllDirty(): void {
        this.mark(this.all);
    }

    /** Помечает секции, отклоняя биты за пределами All. */
    markChanged(sections: Dirty): void {
        this.mark(this.check(sections));
    }

    /** Освобождение пользовательских runtime-данных; вызывается CoreState однократно. */
    dispose(): void {
        // Дополнительных действий не требуется.
    }

    /** Меняет поле только при отличии; имя и значение связаны типом Data. */
    protected setField<K extends keyof Data>(
        key: K,
        value: NoInfer<Data[K]>,
        sections: Dirty,
    ): boolean {
        const mask = this.check(sections);

        if (Object.is(this.data[key], value)) {
            return false;
        }

        this.data[key] = value;
        this.mark(mask);

        return true;
    }

    /** Числовой setter с epsilon; не принимает строковые/булевы поля. */
    protected setFieldApprox<K extends NumericKey<Data>>(
        key: K,
        value: NoInfer<Data[K]>,
        sections: Dirty,
        epsilon = 0.0001,
    ): boolean {
        if (!Number.isFinite(epsilon) || epsilon < 0) {
            throw new RangeError('Invalid epsilon');
        }

        const previous = this.data[key];

        if (
            typeof previous !== 'number' ||
            typeof value !== 'number' ||
            !Number.isFinite(value)
        ) {
            throw new TypeError('Approx setter requires finite numbers');
        }

        const mask = this.check(sections);

        if (Math.abs(previous - value) <= epsilon) {
            return false;
        }

        this.data[key] = value;
        this.mark(mask);

        return true;
    }

    /**
     * Переопределение должно ОТДЕЛИТЬ текущие detailed-данные от новых накоплений.
     * Clear очищает лишь отделённый batch; Restore сливает его обратно при ошибке.
     * Наличие batch заменяет общий ChangedEvent, не дублирует его.
     */
    protected captureDetailedChanges(): DetailedChangeBatch | undefined {
        return undefined;
    }

    /** После load можно восстановить derived caches и подготовить detailed full-refresh. */
    protected onRestored(): void {
        // Дополнительных действий не требуется.
    }

    /** Забирает текущую маску до callbacks: новые MarkChanged останутся следующему batch. */
    [takeBatch](
        send: (dirty: number) => void,
        host: StateHost,
    ): PendingBatch | undefined {
        if (this.dirty === 0) {
            return undefined;
        }

        const dirty = this.dirty;

        this.dirty = 0;

        let detailed: DetailedChangeBatch | undefined;

        try {
            detailed = this.captureDetailedChanges();
        } catch (error) {
            this.dirty = (this.dirty | dirty) >>> 0;

            throw error;
        }

        return {
            send: () => {
                if (detailed) {
                    detailed.send(host);
                } else {
                    send(dirty);
                }
            },
            commit: () => {
                detailed?.clear();
            },
            rollback: () => {
                this.dirty = (this.dirty | dirty) >>> 0;
                detailed?.restore();
            },
        };
    }

    /** Codec уже проверил объект; восстанавливаем data, сохраняя identity state-узла. */
    [restoreData](value: object): void {
        // Старые адресные изменения не должны пережить загрузку другого состояния мира.
        const detailed = this.captureDetailedChanges();

        detailed?.clear();
        this.data = value as Data;
        this.dirty = 0;
        this.onRestored();
        this.markAllDirty();
    }

    /** Проверяет соответствие секций маске All до мутации данных. */
    private check(sections: number): number {
        const mask = mask32(sections);

        if ((mask & ~this.all) >>> 0 !== 0) {
            throw new RangeError('Dirty section is outside All');
        }

        return mask;
    }

    /** Общая запись маски и монотонного debug-счётчика. */
    private mark(mask: number): void {
        if (mask === 0) {
            return;
        }

        this.dirty = (this.dirty | mask) >>> 0;
        this.version++;
    }
}

/** Payload автоматически созданного changed-event сохраняет конкретный тип узла. */
export interface StateChanged<S extends StateNode> {
    readonly state: S;

    readonly dirty: Parameters<S['markChanged']>[0];
}
/** Save-codec читает typed data; сложные поля требуют явной проверки и восстановления. */
export interface StateOptions<S extends StateNode> extends DescriptorOptions {
    readonly codec?: Codec<ReturnType<S['read']>>;

    readonly onDelete?: (state: S) => void;
}
/** Descriptor состояния — единственный ключ для access, changed-events и resource alias. */
export interface StateDef<S extends StateNode> extends DescriptorOptions {
    readonly key: symbol;

    readonly create: () => S;

    readonly type: (value: S) => S;

    readonly changedEvent: EventDef<StateChanged<S>>;

    readonly resource: ResourceDef<S>;

    readonly options: StateOptions<S>;
}

/** Создаёт уникальный typed descriptor; имя не используется как lookup key. */
export function state<S extends StateNode>(
    create: () => S,
    options: StateOptions<S> = {},
): StateDef<S> {
    const debug = options.name === undefined ? {} : { name: options.name };

    return Object.freeze({
        ...options,
        key: Symbol(options.name),
        create,
        type: (state: S) => {
            return state;
        },
        changedEvent: event<StateChanged<S>>(debug),
        resource: resource<S>(debug),
        options,
    });
}

interface StateEntry {
    readonly value: StateNode;

    readonly stableId: string | undefined;

    capture(): PendingBatch | undefined;

    save(context: CodecContext): unknown;

    prepare(value: unknown, context: CodecContext): () => void;

    dispose(): void;
}

/** JSON по умолчанию поддерживает только плоскую запись известных primitive-полей. */
function flatRecord(value: unknown, template: object): object {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new TypeError('State data must be a record');
    }

    const source = value as Record<string, unknown>;
    const shape = template as Record<string, unknown>;
    const keys = Object.keys(shape);

    if (Object.keys(source).length !== keys.length) {
        throw new TypeError('State fields mismatch');
    }

    const result: Record<string, unknown> = {};

    for (const key of keys) {
        if (!Object.hasOwn(source, key)) {
            throw new TypeError('State field missing');
        }

        const item = source[key];
        const initial = shape[key];

        if (
            initial !== null &&
            !['string', 'number', 'boolean'].includes(typeof initial)
        ) {
            throw new TypeError('Complex state data requires an explicit codec');
        }

        if (
            (initial === null && item !== null) ||
            (initial !== null && typeof item !== typeof initial)
        ) {
            throw new TypeError('State field type mismatch');
        }

        if (typeof item === 'number' && !Number.isFinite(item)) {
            throw new TypeError('Invalid state number');
        }

        Object.defineProperty(result, key, {
            value: item,
            writable: true,
            enumerable: true,
            configurable: true,
        });
    }

    return result;
}

/** Реестр состояний, library dirty barrier и логический snapshot. */
export class CoreState {
    private readonly nodes = new Map<symbol, StateEntry>();

    private disposed = false;

    private dispatching = false;

    /** Safe-point guard мира запрещает load/dispose внутри state callbacks. */
    get isDispatching(): boolean {
        return this.dispatching;
    }

    /** Host остаётся владельцем event channels и общей resource-таблицы. */
    constructor(private readonly host: StateHost) {
        // Дополнительных действий не требуется.
    }

    /** Регистрирует state и не владеющий alias того же instance в resources. */
    register<S extends StateNode>(descriptor: StateDef<S>): S {
        this.assertOpen();

        if (this.dispatching) {
            throw new Error('Cannot register state during dispatch');
        }

        if (this.nodes.has(descriptor.key)) {
            throw new Error('State already registered');
        }

        if (
            descriptor.stableId !== undefined &&
            (!descriptor.stableId ||
                [...this.nodes.values()].some((entry) => {
                    return entry.stableId === descriptor.stableId;
                }))
        ) {
            throw new Error('Duplicate or empty state stableId');
        }

        const value = descriptor.create();
        const entry: StateEntry = {
            value,
            stableId: descriptor.stableId,
            capture: () => {
                return value[takeBatch]((dirty) => {
                    return this.host.sendEvent(descriptor.changedEvent, {
                        state: value,
                        dirty: dirty as Parameters<S['markChanged']>[0],
                    });
                }, this.host);
            },
            save: (context) => {
                return descriptor.options.codec
                    ? descriptor.options.codec.write(
                          value.read() as ReturnType<S['read']>,
                          context,
                      )
                    : flatRecord(value.read(), value.read());
            },
            prepare: (raw, context) => {
                const data = descriptor.options.codec
                    ? descriptor.options.codec.read(raw, context)
                    : flatRecord(raw, value.read());

                if (typeof data !== 'object' || data === null || Array.isArray(data)) {
                    throw new TypeError('State codec must return an object');
                }

                return () => {
                    return value[restoreData](data);
                };
            },
            dispose: () => {
                const errors: unknown[] = [];

                try {
                    this.host.deleteResource(descriptor.resource);
                } catch (error) {
                    errors.push(error);
                }

                try {
                    if (descriptor.options.onDelete) {
                        descriptor.options.onDelete(value);
                    } else {
                        value.dispose();
                    }
                } catch (error) {
                    errors.push(error);
                }

                if (errors.length) {
                    throw new AggregateError(errors, 'State dispose failed');
                }
            },
        };

        try {
            this.host.setResource(descriptor.resource, value, false);
        } catch (error) {
            value.dispose();

            throw error;
        }

        this.nodes.set(descriptor.key, entry);

        return value;
    }

    /** Возвращает узел конкретного descriptor без пользовательского cast. */
    get<S extends StateNode>(descriptor: StateDef<S>): S {
        const value = this.tryGet(descriptor);

        if (value === undefined) {
            throw new Error('State is not registered');
        }

        return value;
    }

    /** Отсутствие state выражено явно в типе результата. */
    tryGet<S extends StateNode>(descriptor: StateDef<S>): S | undefined {
        this.assertOpen();

        return this.nodes.get(descriptor.key)?.value as S | undefined;
    }

    /** Помечает все состояния для следующего dispatch. */
    markAllDirty(): void {
        this.assertOpen();

        for (const entry of this.nodes.values()) {
            entry.value.markAllDirty();
        }
    }

    /** Проверяет наличие pending изменений во всём state-слое. */
    hasChanges(): boolean {
        this.assertOpen();

        for (const entry of this.nodes.values()) {
            if (entry.value.hasChanges()) {
                return true;
            }
        }

        return false;
    }

    /**
     * Сначала отделяет все batch, потом отправляет их: новые изменения идут в следующий barrier.
     * При ошибке незавершённые batch возвращаются; повторная отправка может дать дубликат.
     */
    dispatch(): void {
        this.assertOpen();

        if (this.dispatching) {
            throw new Error('Recursive state dispatch is not supported');
        }

        this.dispatching = true;

        const batches: PendingBatch[] = [];
        let completed = 0;

        try {
            for (const entry of this.nodes.values()) {
                const batch = entry.capture();

                if (batch) {
                    batches.push(batch);
                }
            }

            for (const batch of batches) {
                batch.send();
                batch.commit();
                completed++;
            }
        } catch (error) {
            const errors: unknown[] = [error];

            for (let i = completed; i < batches.length; i++) {
                try {
                    batches[i]?.rollback();
                } catch (rollbackError) {
                    errors.push(rollbackError);
                }
            }

            throw errors.length === 1
                ? error
                : new AggregateError(errors, 'State dispatch rollback failed');
        } finally {
            this.dispatching = false;
        }
    }

    /** Сохраняет только узлы с явным stableId; dirty/events/runtime handles не записываются. */
    save(context: CodecContext): unknown {
        this.assertOpen();

        if (this.dispatching) {
            throw new Error('Cannot save during state dispatch');
        }

        const records: { id: string; data: unknown }[] = [];

        for (const entry of this.nodes.values()) {
            if (entry.stableId !== undefined) {
                records.push({ id: entry.stableId, data: entry.save(context) });
            }
        }

        return records;
    }

    /** Валидирует весь state snapshot до мутации; возвращает одноразовое применение в тот же registry. */
    prepareLoad(raw: unknown, context: CodecContext): () => void {
        this.assertOpen();

        if (this.dispatching) {
            throw new Error('Cannot load during state dispatch');
        }

        if (!Array.isArray(raw)) {
            throw new TypeError('Invalid state snapshot');
        }

        const entries = new Map<string, StateEntry>();

        for (const entry of this.nodes.values()) {
            if (entry.stableId !== undefined) {
                entries.set(entry.stableId, entry);
            }
        }

        const apply: (() => void)[] = [];
        const seen = new Set<string>();

        for (const record of raw as unknown[]) {
            if (
                typeof record !== 'object' ||
                record === null ||
                !('id' in record) ||
                !('data' in record) ||
                typeof record.id !== 'string'
            ) {
                throw new TypeError('Invalid state record');
            }

            const entry = entries.get(record.id);

            if (!entry || seen.has(record.id)) {
                throw new Error('Unknown or duplicate state schema');
            }

            seen.add(record.id);
            apply.push(entry.prepare(record.data, context));
        }

        if (seen.size !== entries.size) {
            throw new Error('State snapshot schemas mismatch');
        }

        let used = false;

        return () => {
            this.assertOpen();

            if (used || this.dispatching) {
                throw new Error('Prepared state load is no longer applicable');
            }

            used = true;

            for (const restore of apply) {
                restore();
            }
        };
    }

    /** Однократно освобождает все state; ошибка одного узла не прерывает очистку остальных. */
    dispose(): void {
        if (this.disposed) {
            return;
        }

        if (this.dispatching) {
            throw new Error('Cannot dispose during state dispatch');
        }

        this.disposed = true;

        const entries = [...this.nodes.values()];

        this.nodes.clear();

        const errors: unknown[] = [];

        for (const entry of entries) {
            try {
                entry.dispose();
            } catch (error) {
                errors.push(error);
            }
        }

        if (errors.length) {
            throw new AggregateError(errors, 'State registry dispose failed');
        }
    }

    /** Не позволяет обращаться к закрытому registry. */
    private assertOpen(): void {
        if (this.disposed) {
            throw new Error('State registry is disposed');
        }
    }
}
