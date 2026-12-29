import type { MultiDef } from './descriptors.js';

/** Повторяемые записи; view связан с lifetime сущности, массив переиспользуется. */
export class MultiValue<T extends object> {
    private readonly slots: (T | undefined)[] = [];

    private activeLength = 0;

    private releasing = false;

    constructor(
        private readonly def: MultiDef<T>,
        private readonly assertAlive: () => void,
        private readonly observe: (value: T) => void = () => {
            // Дополнительных действий не требуется.
        },
        private readonly invoke: <R>(action: () => R) => R = (action) => {
            return action();
        },
    ) {
        // Дополнительных действий не требуется.
    }

    private check(): void {
        this.assertAlive();

        if (this.releasing) {
            throw new Error('Multi cleanup in progress');
        }
    }

    get length(): number {
        this.check();

        return this.activeLength;
    }

    private reusable(value: T): boolean {
        if (this.def.clone || this.def.onDelete) {
            return false;
        }

        for (const key in value) {
            if (!Object.hasOwn(value, key)) {
                continue;
            }

            const item = value[key];

            if (
                item !== null &&
                (typeof item === 'object' || typeof item === 'function')
            ) {
                return false;
            }
        }

        return true;
    }

    /** Добавляет собственную копию данных, используя clone hook для вложенных объектов. */
    add(value?: NoInfer<T>): T {
        this.check();
        value ??= this.invoke(this.def.create);

        let copy: T;
        const slot = this.slots[this.activeLength];

        if (slot && this.reusable(value)) {
            for (const key in slot) {
                if (Object.hasOwn(slot, key) && !Object.hasOwn(value, key)) {
                    Reflect.deleteProperty(slot, key);
                }
            }

            copy = Object.assign(slot, value);
        } else {
            copy = this.def.clone
                ? this.invoke(() => {
                      return this.def.clone!(value);
                  })
                : { ...value };
        }

        return this.append(copy);
    }

    /** @internal Копия уже подготовлена World.Copy через descriptor.clone ровно один раз. */
    addPrepared(value: T): T {
        this.check();

        return this.append(value);
    }

    private append(copy: T): T {
        this.observe(copy);

        try {
            if (this.def.onAdd) {
                this.invoke(() => {
                    return this.def.onAdd!(copy);
                });
            }
        } catch (error) {
            this.slots[this.activeLength] = undefined;

            try {
                this.invoke(() => {
                    return this.def.onDelete?.(copy);
                });
            } catch (cleanup) {
                throw new AggregateError([error, cleanup], 'Multi OnAdd rollback failed');
            }

            throw error;
        }

        this.slots[this.activeLength++] = copy;

        return copy;
    }

    get(index: number): T {
        this.check();

        const value = this.slots[index];

        if (
            !Number.isInteger(index) ||
            index < 0 ||
            index >= this.activeLength ||
            value === undefined
        ) {
            throw new RangeError('Multi index out of range');
        }

        return value;
    }

    /** Ordered remove по умолчанию; unordered заменяет удалённую запись последней. */
    remove(index: number, ordered = true): void {
        const value = this.get(index);

        this.activeLength--;

        if (ordered) {
            for (let i = index; i < this.activeLength; i++) {
                this.slots[i] = this.slots[i + 1];
            }
        } else if (index < this.activeLength) {
            this.slots[index] = this.slots[this.activeLength];
        }

        this.slots[this.activeLength] = this.reusable(value) ? value : undefined;

        if (this.def.onDelete) {
            this.invoke(() => {
                return this.def.onDelete!(value);
            });
        }
    }

    clear(): void {
        this.check();
        this.release();
    }

    /** Внутренний teardown разрешён после удаления сущности; callbacks выполняются ровно один раз. */
    release(): void {
        if (this.releasing) {
            throw new Error('Recursive Multi cleanup');
        }

        this.releasing = true;

        const count = this.activeLength;

        this.activeLength = 0;

        const errors: unknown[] = [];

        try {
            for (let i = 0; i < count; i++) {
                const value = this.slots[i]!;

                if (!this.reusable(value)) {
                    this.slots[i] = undefined;
                }

                try {
                    if (this.def.onDelete) {
                        this.invoke(() => {
                            return this.def.onDelete!(value);
                        });
                    }
                } catch (e) {
                    errors.push(e);
                }
            }
        } finally {
            this.releasing = false;
        }

        if (errors.length) {
            throw new AggregateError(errors, 'Multi cleanup failed');
        }
    }

    /** Snapshot не раскрывает mutable backing array вызывающему коду. */
    values(): readonly T[] {
        this.check();

        return this.slots.slice(0, this.activeLength) as T[];
    }
}
