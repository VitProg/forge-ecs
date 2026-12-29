import type { DescriptorBase, EventDef } from './descriptors.js';

/** Служебные методы недоступны потребителю через экспортируемые строковые имена. */
const beginRead = Symbol('EventBus.BeginRead');
const endRead = Symbol('EventBus.EndRead');

/** Конверт события; payload общий для получателей и не должен ими изменяться. */
export interface EventRecord<T> {
    readonly value: T;
}

/** Независимый курсор канала. Освобождение повторно безопасно. */
export interface EventReceiver<T> {
    readonly isDisposed: boolean;

    forEach(callback: (event: EventRecord<T>) => void): void;

    dispose(): void;
}

/** Стирание payload-типа ограничено внутренней таблицей каналов. */
interface ChannelBase {
    readonly definition: DescriptorBase;

    readonly bufferedCount: number;

    readonly receiverCount: number;

    clear(): void;

    dispose(): void;
}

/** Реализация получателя не экспортируется, владение проверяется шиной. */
class Receiver<T> implements EventReceiver<T> {
    #disposed = false;

    #reading = false;

    #cursor: number;

    constructor(
        readonly owner: EventBus,
        readonly channel: Channel<T>,
        cursor: number,
    ) {
        this.#cursor = cursor;
    }

    get isDisposed(): boolean {
        return this.#disposed;
    }

    get cursor(): number {
        return this.#cursor;
    }

    /** Сбрасывает позицию при Clear, сохраняя защиту от вложенного чтения. */
    reset(cursor: number): void {
        this.#cursor = cursor;
    }

    /** Читает только batch, существовавший до входа; текущая запись потребляется до callback. */
    forEach(callback: (event: EventRecord<T>) => void): void {
        if (this.owner.isDisposed) {
            throw new Error('Event bus is disposed');
        }

        if (this.#disposed) {
            throw new Error('Event receiver is disposed');
        }

        if (this.#reading) {
            throw new Error('Nested reading of the same event receiver is not allowed');
        }

        this.owner[beginRead]();
        this.#reading = true;

        const revision = this.channel.revision;
        const end = this.channel.end;

        try {
            while (
                !this.#disposed &&
                revision === this.channel.revision &&
                this.#cursor < end
            ) {
                const record = this.channel.at(this.#cursor);

                this.#cursor++;
                callback(record);
            }
        } finally {
            this.#reading = false;
            this.owner[endRead]();
            this.channel.reclaim();
        }
    }

    /** Удаляет только собственный cursor; другие получатели сохраняют непрочитанные записи. */
    dispose(): void {
        if (this.#disposed) {
            return;
        }

        this.#disposed = true;
        this.channel.remove(this);
    }
}

/** Один массив канала и абсолютные cursors; префикс освобождается по самому медленному receiver. */
class Channel<T> implements ChannelBase {
    readonly #receivers = new Set<Receiver<T>>();

    #records: EventRecord<T>[] = [];

    #base = 0;

    #revision = 0;

    constructor(readonly definition: EventDef<T>) {
        // Дополнительных действий не требуется.
    }

    get revision(): number {
        return this.#revision;
    }

    get end(): number {
        return this.#base + this.#records.length;
    }

    get bufferedCount(): number {
        return this.#records.length;
    }

    get receiverCount(): number {
        return this.#receivers.size;
    }

    /** Поздний receiver начинает после уже отправленных событий. */
    register(owner: EventBus): EventReceiver<T> {
        const receiver = new Receiver(owner, this, this.end);

        this.#receivers.add(receiver);

        return receiver;
    }

    /** Копирование определяется clone descriptor; без него payload заимствован до чтения. */
    send(value: T): void {
        if (this.#receivers.size === 0) {
            return;
        }

        const payload = this.definition.clone ? this.definition.clone(value) : value;

        this.#records.push(Object.freeze({ value: payload }));
    }

    /** Возвращает запись только в пределах удерживаемого диапазона. */
    at(sequence: number): EventRecord<T> {
        const record = this.#records[sequence - this.#base];

        if (record === undefined) {
            throw new Error('Event cursor is outside retained channel range');
        }

        return record;
    }

    remove(receiver: Receiver<T>): void {
        this.#receivers.delete(receiver);
        this.reclaim();
    }

    /** Удаляет прочитанный всеми префикс; медленный receiver намеренно удерживает очередь. */
    reclaim(): void {
        let minimum = this.end;

        for (const receiver of this.#receivers) {
            minimum = Math.min(minimum, receiver.cursor);
        }

        const count = minimum - this.#base;

        if (count === 0) {
            return;
        }

        if (count === this.#records.length) {
            this.#records.length = 0;
        } else {
            this.#records.splice(0, count);
        }

        this.#base = minimum;
    }

    /** События не сохраняются при reset/load; подписки остаются рабочими. */
    clear(): void {
        this.#records.length = 0;
        this.#base = 0;
        this.#revision++;

        for (const receiver of this.#receivers) {
            receiver.reset(0);
        }
    }

    /** Инвалидирует receivers и освобождает все удерживаемые payload references. */
    dispose(): void {
        this.clear();

        for (const receiver of this.#receivers) {
            receiver.dispose();
        }

        this.#receivers.clear();
    }
}

/** Типизированная шина без глобального состояния, replay и скрытого владения payload resources. */
export class EventBus {
    readonly #channels = new Map<symbol, ChannelBase>();

    #disposed = false;

    #readingDepth = 0;

    /** True до выхода из всех ForEach, даже если активный receiver уже удалён. */
    get isReading(): boolean {
        return this.#readingDepth !== 0;
    }

    /** @internal Начало чтения учитывается шиной независимо от lifetime receiver. */
    [beginRead](): void {
        this.assertActive();
        this.#readingDepth++;
    }

    /** @internal Наконец выполняется даже после исключения, Dispose receiver или шины. */
    [endRead](): void {
        this.#readingDepth--;
    }

    /** Суммарное число записей, удерживаемых всеми каналами; полезно для проверки churn. */
    get bufferedEventCount(): number {
        let count = 0;

        for (const channel of this.#channels.values()) {
            count += channel.bufferedCount;
        }

        return count;
    }

    /** Число действующих подписок всех каналов. */
    get receiverCount(): number {
        let count = 0;

        for (const channel of this.#channels.values()) {
            count += channel.receiverCount;
        }

        return count;
    }

    /** После Dispose шина не может использоваться повторно. */
    get isDisposed(): boolean {
        return this.#disposed;
    }

    /** Создаёт независимый receiver, который видит только последующие SendEvent. */
    registerEventReceiver<T>(definition: EventDef<T>): EventReceiver<T> {
        return (
            this.getChannel(definition)
                .register(this)
        );
    }

    /** Без receivers запись не сохраняется; onAdd/onDelete компонента для событий не вызываются. */
    sendEvent<T>(definition: EventDef<T>, value: NoInfer<T>): void {
        this.getChannel(definition)
            .send(value);
    }

    /** Запрещает удалять receiver другой шины или произвольную структурную имитацию. */
    deleteEventReceiver<T>(receiver: EventReceiver<T>): void {
        this.assertActive();

        if (!(receiver instanceof Receiver) || receiver.owner !== this) {
            throw new Error('Event receiver belongs to another event bus');
        }

        receiver.dispose();
    }

    /** Удаляет очереди без потери действующих подписок. */
    clear(): void {
        this.assertActive();

        for (const channel of this.#channels.values()) {
            channel.clear();
        }
    }

    /** Повторный Dispose безопасен; после него send/register/read запрещены. */
    dispose(): void {
        if (this.#disposed) {
            return;
        }

        this.#disposed = true;

        for (const channel of this.#channels.values()) {
            channel.dispose();
        }

        this.#channels.clear();
    }

    /** Проверяет жизненный цикл перед изменениями каналов. */
    private assertActive(): void {
        if (this.#disposed) {
            throw new Error('Event bus is disposed');
        }
    }

    /** Единственный cast снимает стирание T после проверки идентичности descriptor. */
    private getChannel<T>(definition: EventDef<T>): Channel<T> {
        this.assertActive();

        if (definition.kind !== 'event') {
            throw new Error('Expected an event descriptor');
        }

        const existing = this.#channels.get(definition.key);

        if (existing !== undefined) {
            if (existing.definition !== definition) {
                throw new Error('Event descriptor key collision');
            }

            return existing as Channel<T>;
        }

        const channel = new Channel(definition);

        this.#channels.set(definition.key, channel);

        return channel;
    }
}
