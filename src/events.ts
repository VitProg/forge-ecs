import type { DescriptorBase, EventDef } from './descriptors.js';

/** Internal methods are unavailable to consumers through exported string names. */
const beginRead = Symbol('EventBus.BeginRead');
const endRead = Symbol('EventBus.EndRead');

/** Event envelope; payload is shared by recipients and must not be modified by them. */
export interface EventRecord<T> {
    readonly value: T;
}

/** Observes event sends for diagnostics without registering a receiver. */
export interface EventObservation {
    readonly definition: EventDef<unknown>;
    readonly value: unknown;
    readonly stage: 'before' | 'completed' | 'failed';
    readonly error?: unknown;
}

/** Independent channel cursor. Release is safe to repeat. */
export interface EventReceiver<T> {
    readonly isDisposed: boolean;

    forEach(callback: (event: EventRecord<T>) => void): void;

    dispose(): void;
}

/** Erasing the payload type is limited to the internal channel table. */
interface ChannelBase {
    readonly definition: DescriptorBase;

    readonly bufferedCount: number;

    readonly receiverCount: number;

    clear(): void;

    dispose(): void;
}

/** Recipient implementation is not exported; ownership is checked by the bus. */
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

    /** Resets the position on Clear while preserving protection from nested reads. */
    reset(cursor: number): void {
        this.#cursor = cursor;
    }

    /** Reads only the batch that existed on entry; the current record is consumed before the callback. */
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

    /** Removes only its own cursor; other recipients keep their unread records. */
    dispose(): void {
        if (this.#disposed) {
            return;
        }

        this.#disposed = true;
        this.channel.remove(this);
    }
}

/** One channel array and absolute cursors; the prefix is released up to the slowest receiver. */
class Channel<T> implements ChannelBase {
    readonly #receivers = new Set<Receiver<T>>();

    #records: EventRecord<T>[] = [];

    #base = 0;

    #revision = 0;

    constructor(readonly definition: EventDef<T>) {
        // No additional action is required.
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

    /** A late receiver starts after events already sent. */
    register(owner: EventBus): EventReceiver<T> {
        const receiver = new Receiver(owner, this, this.end);

        this.#receivers.add(receiver);

        return receiver;
    }

    /** Copying is determined by the clone descriptor; without one, payload is borrowed until read. */
    send(value: T): void {
        if (this.#receivers.size === 0) {
            return;
        }

        const payload = this.definition.clone ? this.definition.clone(value) : value;

        this.#records.push(Object.freeze({ value: payload }));
    }

    /** Returns a record only within the retained range. */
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

    /** Removes the prefix read by everyone; a slow receiver intentionally retains the queue. */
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

    /** Events are not preserved across reset/load; subscriptions remain active. */
    clear(): void {
        this.#records.length = 0;
        this.#base = 0;
        this.#revision++;

        for (const receiver of this.#receivers) {
            receiver.reset(0);
        }
    }

    /** Invalidates receivers and releases all retained payload references. */
    dispose(): void {
        this.clear();

        for (const receiver of this.#receivers) {
            receiver.dispose();
        }

        this.#receivers.clear();
    }
}

/** Typed bus without global state, replay, or hidden ownership of payload resources. */
export class EventBus {
    readonly #channels = new Map<symbol, ChannelBase>();

    readonly #observers = new Set<(entry: EventObservation) => void>();

    #notifying = false;

    #disposed = false;

    #readingDepth = 0;

    /** True until all ForEach calls have exited, even if the active receiver has already been removed. */
    get isReading(): boolean {
        return this.#readingDepth !== 0;
    }

    /** @internal The bus tracks the start of reading independently of receiver lifetime. */
    [beginRead](): void {
        this.assertActive();
        this.#readingDepth++;
    }

    /** @internal Always runs even after an exception or disposal of the receiver or bus. */
    [endRead](): void {
        this.#readingDepth--;
    }

    /** Total number of records retained by all channels; useful for checking churn. */
    get bufferedEventCount(): number {
        let count = 0;

        for (const channel of this.#channels.values()) {
            count += channel.bufferedCount;
        }

        return count;
    }

    /** Returns the channel definitions used by this bus. */
    getDefinitions(): readonly EventDef<any>[] {
        return Array.from(this.#channels.values(), (channel) => {
            return channel.definition as EventDef<any>;
        });
    }

    /** Number of active subscriptions across all channels. */
    get receiverCount(): number {
        let count = 0;

        for (const channel of this.#channels.values()) {
            count += channel.receiverCount;
        }

        return count;
    }

    /** The bus cannot be reused after Dispose. */
    get isDisposed(): boolean {
        return this.#disposed;
    }

    /** Attaches a diagnostic observer. Calling the returned unsubscribe function repeatedly is safe. */
    observe(observer: (entry: EventObservation) => void): () => void {
        this.assertActive();

        if (typeof observer !== 'function') {
            throw new TypeError('Expected an event observer');
        }

        const subscription = (entry: EventObservation): void => {
            return observer(entry);
        };

        this.#observers.add(subscription);

        return () => {
            this.#observers.delete(subscription);
        };
    }

    /** Observer errors and recursive notifications do not affect event delivery. */
    private notify(entry: EventObservation): void {
        if (this.#notifying) {
            return;
        }

        this.#notifying = true;

        try {
            for (const observer of [...this.#observers]) {
                try {
                    observer(entry);
                } catch {
                    /* Diagnostics must not change bus behavior. */
                }
            }
        } finally {
            this.#notifying = false;
        }
    }

    /** Creates an independent receiver that sees only subsequent SendEvent calls. */
    registerEventReceiver<T>(definition: EventDef<T>): EventReceiver<T> {
        return (
            this.getChannel(definition)
                .register(this)
        );
    }

    /** Without receivers, records are not retained; component onAdd/onDelete callbacks are not invoked for events. */
    sendEvent<T>(definition: EventDef<T>, value: NoInfer<T>): void {
        if (this.#observers.size === 0 || this.#notifying) {
            this.getChannel(definition)
                .send(value);

            return;
        }

        const observed = definition as unknown as EventDef<unknown>;

        this.notify({ definition: observed, value, stage: 'before' });

        try {
            this.getChannel(definition)
                .send(value);
        } catch (error) {
            this.notify({ definition: observed, value, stage: 'failed', error });

            throw error;
        }

        this.notify({ definition: observed, value, stage: 'completed' });
    }

    /** Prevents removing a receiver owned by another bus or an arbitrary structural imitation. */
    deleteEventReceiver<T>(receiver: EventReceiver<T>): void {
        this.assertActive();

        if (!(receiver instanceof Receiver) || receiver.owner !== this) {
            throw new Error('Event receiver belongs to another event bus');
        }

        receiver.dispose();
    }

    /** Removes queues without losing active subscriptions. */
    clear(): void {
        this.assertActive();

        for (const channel of this.#channels.values()) {
            channel.clear();
        }
    }

    /** Repeated Dispose is safe; send/register/read are prohibited afterward. */
    dispose(): void {
        if (this.#disposed) {
            return;
        }

        this.#disposed = true;

        for (const channel of this.#channels.values()) {
            channel.dispose();
        }

        this.#channels.clear();
        this.#observers.clear();
    }

    /** Checks lifecycle before changing channels. */
    private assertActive(): void {
        if (this.#disposed) {
            throw new Error('Event bus is disposed');
        }
    }

    /** The only cast removes T erasure after checking descriptor identity. */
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
