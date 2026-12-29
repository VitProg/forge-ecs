import { component } from './descriptors.js';
import type { ComponentDef, ValueOptions } from './descriptors.js';

/** Supported physical representations of a numeric field. */
export type NumericKind = 'f32' | 'f64' | 'i32' | 'u32';
/** Runtime schema for one field; the user's record data type remains number. */
export interface NumericField<K extends NumericKind = NumericKind> {
    readonly kind: K;
}

export const F32: NumericField<'f32'> = Object.freeze({ kind: 'f32' });
export const F64: NumericField<'f64'> = Object.freeze({ kind: 'f64' });
export const I32: NumericField<'i32'> = Object.freeze({ kind: 'i32' });
export const U32: NumericField<'u32'> = Object.freeze({ kind: 'u32' });
/** Field names belong to a specific typed schema; lookup by arbitrary string is unnecessary. */
export type NumericSchema = Readonly<Record<string, NumericField>>;

export type NumericRecord<S extends NumericSchema> = { -readonly [K in keyof S]: number };

export type NumericArray<K extends NumericKind> = K extends 'f32'
    ? Float32Array
    : K extends 'f64'
      ? Float64Array
      : K extends 'i32'
        ? Int32Array
        : Uint32Array;

export type NumericColumns<S extends NumericSchema> = {
    readonly [K in keyof S]: NumericArray<S[K]['kind']>;
};
/** Index borrowed by a ForColumns callback; an arbitrary number is not a proven index. */
declare const columnScope: unique symbol;

export type ColumnIndex<Scope> = Scope &
    number & { readonly [columnScope]: (scope: Scope) => Scope };
/** A real TypedArray with guaranteed elements for indices in its callback. */
export type QueryNumericArray<K extends NumericKind, Scope> = NumericArray<K> &
    Record<ColumnIndex<Scope>, number>;
/** Typed columns bound to the scope of the current ForColumns callback. */
export type QueryNumericColumns<S extends NumericSchema, Scope> = {
    readonly [K in keyof S]: QueryNumericArray<S[K]['kind'], Scope>;
};
/** Numeric descriptor is compatible with the regular component API but stores data in columns. */
export interface NumericDef<S extends NumericSchema> extends ComponentDef<
    NumericRecord<S>
> {
    readonly numeric: S;
}

type AnyNumericArray = Float32Array | Float64Array | Int32Array | Uint32Array;

interface Column {
    readonly key: string;

    readonly field: NumericField;

    array: AnyNumericArray;
}

/** Validates and detaches the runtime schema from subsequent mutations of the caller-owned object. */
function prepareSchema<S extends NumericSchema>(schema: S): S {
    if (typeof schema !== 'object' || schema === null || Array.isArray(schema)) {
        throw new TypeError('Numeric schema must be a record');
    }

    const result: Record<string, NumericField> = {};
    const keys = Reflect.ownKeys(schema);

    if (keys.length === 0) {
        throw new TypeError('Numeric schema must contain at least one field');
    }

    for (const key of keys) {
        if (typeof key !== 'string') {
            throw new TypeError('Numeric field keys must be strings');
        }

        const field: unknown = schema[key];

        if (typeof field !== 'object' || field === null || !('kind' in field)) {
            throw new TypeError('Invalid numeric field descriptor');
        }

        const canonical =
            field.kind === 'f32'
                ? F32
                : field.kind === 'f64'
                  ? F64
                  : field.kind === 'i32'
                    ? I32
                    : field.kind === 'u32'
                      ? U32
                      : undefined;

        if (canonical === undefined) {
            throw new TypeError('Unknown numeric field kind');
        }

        Object.defineProperty(result, key, {
            value: canonical,
            enumerable: true,
            writable: false,
            configurable: false,
        });
    }

    return Object.freeze(result) as S;
}

/** Creates a typed numeric component; the factory still returns an ordinary default record. */
export function numericComponent<const S extends NumericSchema>(
    schema: S,
    options: ValueOptions<NoInfer<NumericRecord<S>>> = {},
): NumericDef<S> {
    const numeric = prepareSchema(schema);
    const keys = Object.keys(numeric);
    const create = (): NumericRecord<S> => {
        const value: Record<string, number> = {};

        for (const key of keys) {
            Object.defineProperty(value, key, {
                value: 0,
                writable: true,
                enumerable: true,
                configurable: true,
            });
        }

        return value as NumericRecord<S>;
    };
    const codec = options.codec ?? {
        write: (value: NumericRecord<S>) => {
            return normalizedRecord(numeric, keys, value);
        },
        read: (value: unknown) => {
            return normalizedRecord(numeric, keys, value);
        },
    };

    return Object.freeze({ ...component(create, { ...options, codec }), numeric });
}

/** Allocates the strictly specified array type, not one inferred from the first number written. */
function allocate(kind: NumericKind, capacity: number): AnyNumericArray {
    switch (kind) {
        case 'f32':
            return new Float32Array(capacity);
        case 'f64':
            return new Float64Array(capacity);
        case 'i32':
            return new Int32Array(capacity);
        case 'u32':
            return new Uint32Array(capacity);
    }
}

/** Validates the numeric domain before writing; Float32 rounds as the physical column does. */
function normalized(value: unknown, field: NumericField): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new TypeError('Numeric value must be finite');
    }

    if (
        field.kind === 'i32' &&
        (!Number.isInteger(value) || value < -2147483648 || value > 2147483647)
    ) {
        throw new RangeError('Numeric value is outside Int32');
    }

    if (
        field.kind === 'u32' &&
        (!Number.isInteger(value) || value < 0 || value > 4294967295)
    ) {
        throw new RangeError('Numeric value is outside Uint32');
    }

    const result = field.kind === 'f32' ? Math.fround(value) : value;

    if (!Number.isFinite(result)) {
        throw new RangeError('Numeric value is outside Float32');
    }

    return result;
}

/** Explicit numeric schema validates a cold-world snapshot without creating a component factory. */
function normalizedRecord<S extends NumericSchema>(
    schema: S,
    keys: readonly string[],
    raw: unknown,
): NumericRecord<S> {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        throw new TypeError('Numeric data must be a record');
    }

    let count = 0;

    for (const key in raw) {
        if (Object.hasOwn(raw, key)) {
            if (!Object.hasOwn(schema, key)) {
                throw new TypeError('Unknown numeric field');
            }

            count++;
        }
    }

    if (count !== keys.length) {
        throw new TypeError('Numeric fields mismatch');
    }

    const source = raw as Record<string, unknown>;
    const result: Record<string, number> = {};

    for (const key of keys) {
        Object.defineProperty(result, key, {
            value: normalized(source[key], schema[key]!),
            writable: true,
            enumerable: true,
            configurable: true,
        });
    }

    return result as NumericRecord<S>;
}

/**
 * Columns are indexed by entity ID. get creates a view only for the first Ref in that
 * lifetime. For hot passes, columns exposes TypedArrays without per-entity wrappers. A
 * previously extracted TypedArray does not change size after grow; the stable columns
 * object returns new arrays.
 */
export class NumericSlots<S extends NumericSchema> {
    readonly schema: S;

    readonly columns: NumericColumns<S>;

    private readonly fields: Column[];

    private readonly scratch: Float64Array;

    private present = new Uint8Array(0);

    private revisions = new Float64Array(0);

    private readonly views: (NumericRecord<S> | undefined)[] = [];

    private revision = 0;

    private presentCount = 0;

    private writing = false;

    /** Initial capacity is optional; growth happens outside the user column loop. */
    constructor(schema: S, initialCapacity = 0) {
        this.schema = prepareSchema(schema);

        const columns: Record<string, AnyNumericArray> = {};

        this.fields = Object.keys(this.schema)
            .map((key) => {
                const column: Column = {
                    key,
                    field: this.schema[key]!,
                    array: allocate(this.schema[key]!.kind, 0),
                };

                Object.defineProperty(columns, key, {
                    enumerable: true,
                    configurable: false,
                    get: () => {
                        return column.array;
                    },
                });

                return column;
            });
        this.columns = Object.freeze(columns) as NumericColumns<S>;
        this.scratch = new Float64Array(this.fields.length);

        if (
            !Number.isSafeInteger(initialCapacity) ||
            initialCapacity < 0 ||
            initialCapacity > 0xffffffff
        ) {
            throw new RangeError('Invalid numeric capacity');
        }

        if (initialCapacity) {
            this.ensureCapacity(initialCapacity);
        }
    }

    get capacity(): number {
        return this.present.length;
    }

    get count(): number {
        return this.presentCount;
    }

    /** Presence is separate from value: zero is a valid component. */
    has(id: number): boolean {
        return (
            Number.isSafeInteger(id) &&
            id >= 0 &&
            id < this.present.length &&
            this.present[id] === 1
        );
    }

    /** Returns a stable mutable view, or undefined when the component is absent. */
    get(id: number): NumericRecord<S> | undefined {
        if (!this.has(id)) {
            return undefined;
        }

        const cached = this.views[id];

        if (cached !== undefined) {
            return cached;
        }

        const revision = this.revisions[id]!;
        const view: Record<string, number> = {};

        for (const column of this.fields) {
            Object.defineProperty(view, column.key, {
                enumerable: true,
                configurable: false,
                get: () => {
                    this.assertView(id, revision);

                    return column.array[id]!;
                },
                set: (value: unknown) => {
                    this.assertView(id, revision);
                    this.assertMutable();
                    column.array[id] = normalized(value, column.field);
                },
            });
        }

        const typed = Object.preventExtensions(view) as NumericRecord<S>;

        this.views[id] = typed;

        return typed;
    }

    /** Plain record for snapshot/onDelete; does not allocate or expose the cached Ref view. */
    snapshot(id: number): NumericRecord<S> | undefined {
        if (!this.has(id)) {
            return undefined;
        }

        const value: Record<string, number> = {};

        for (const column of this.fields) {
            Object.defineProperty(value, column.key, {
                value: column.array[id]!,
                enumerable: true,
                configurable: true,
                writable: true,
            });
        }

        return value as NumericRecord<S>;
    }

    /** Validates the full record before any writes, including rejecting extra fields. */
    validate(value: NoInfer<NumericRecord<S>>): void {
        this.assertMutable();
        this.writing = true;

        try {
            this.prepare(value);
        } finally {
            this.writing = false;
        }
    }

    /** Copies values into columns without creating a Ref view; an invalid record leaves the row unchanged. */
    set(id: number, value: NoInfer<NumericRecord<S>>): void {
        this.assertMutable();

        if (!Number.isSafeInteger(id) || id < 0 || id >= 0xffffffff) {
            throw new RangeError('Invalid numeric entity ID');
        }

        this.writing = true;

        try {
            this.prepare(value);

            const existed = this.has(id);

            if (!existed && this.revision >= Number.MAX_SAFE_INTEGER) {
                throw new RangeError('Numeric lifetime counter exhausted');
            }

            this.ensureCapacity(id + 1);

            for (let index = 0; index < this.fields.length; index++) {
                this.fields[index]!.array[id] = this.scratch[index]!;
            }

            if (!existed) {
                this.present[id] = 1;
                this.revisions[id] = ++this.revision;
                this.presentCount++;
            }
        } finally {
            this.writing = false;
        }
    }

    /** Adds a zero-default row without creating a record/view; existing data is preserved. */
    ensure(id: number): void {
        this.assertMutable();

        if (!Number.isSafeInteger(id) || id < 0 || id >= 0xffffffff) {
            throw new RangeError('Invalid numeric entity ID');
        }

        if (this.has(id)) {
            return;
        }

        if (this.revision >= Number.MAX_SAFE_INTEGER) {
            throw new RangeError('Numeric lifetime counter exhausted');
        }

        this.ensureCapacity(id + 1);

        for (let index = 0; index < this.fields.length; index++) {
            this.fields[index]!.array[id] = 0;
        }

        this.present[id] = 1;
        this.revisions[id] = ++this.revision;
        this.presentCount++;
    }

    /** Removal immediately invalidates the old view, even if the ID is later reused. */
    delete(id: number): boolean {
        this.assertMutable();

        if (!this.has(id)) {
            return false;
        }

        this.present[id] = 0;
        this.presentCount--;

        if (id < this.views.length) {
            this.views[id] = undefined;
        }

        return true;
    }

    /** Resets presence and the view cache; the lifetime counter remains monotonic. */
    clear(): void {
        this.assertMutable();
        this.present.fill(0);
        this.views.length = 0;
        this.presentCount = 0;
    }

    /** Releases backing buffers while preserving columns/view closures and the monotonic lifetime counter. */
    release(): void {
        this.assertMutable();
        this.present = new Uint8Array(0);
        this.revisions = new Float64Array(0);
        this.views.length = 0;
        this.presentCount = 0;

        for (let index = 0; index < this.fields.length; index++) {
            const column = this.fields[index]!;

            column.array = allocate(column.field.kind, 0);
        }
    }

    *keys(): IterableIterator<number> {
        for (let id = 0; id < this.present.length; id++) {
            if (this.present[id] === 1) {
                yield id;
            }
        }
    }

    /** An invalid second field must not leave the first field partially updated. */
    private prepare(value: NumericRecord<S>): void {
        if (typeof value !== 'object' || value === null || Array.isArray(value)) {
            throw new TypeError('Numeric data must be a record');
        }

        let count = 0;

        for (const key in value) {
            if (Object.hasOwn(value, key)) {
                if (!Object.hasOwn(this.schema, key)) {
                    throw new TypeError('Unknown numeric field');
                }

                count++;
            }
        }

        if (count !== this.fields.length) {
            throw new TypeError('Numeric fields mismatch');
        }

        const record = value as Record<string, unknown>;

        for (let index = 0; index < this.fields.length; index++) {
            const column = this.fields[index]!;

            this.scratch[index] = normalized(record[column.key], column.field);
        }
    }

    /** Protects the scratch buffer from reentrant caller-owned getters. */
    private assertMutable(): void {
        if (this.writing) {
            throw new Error('Numeric write is already in progress');
        }
    }

    /** Checks lifetime when accessing through a previously issued Ref. */
    private assertView(id: number, revision: number): void {
        if (this.present[id] !== 1 || this.revisions[id] !== revision) {
            throw new Error('Numeric view is stale');
        }
    }

    /** Grow replaces arrays, but not Column objects captured by getters of existing views. */
    private ensureCapacity(required: number): void {
        if (required <= this.present.length) {
            return;
        }

        const capacity = Math.max(
            required,
            this.present.length ? this.present.length * 2 : 64,
        );
        const present = new Uint8Array(capacity);

        present.set(this.present);

        const revisions = new Float64Array(capacity);

        revisions.set(this.revisions);

        const arrays = this.fields.map((column) => {
            const array = allocate(column.field.kind, capacity);

            array.set(column.array);

            return array;
        });

        this.present = present;
        this.revisions = revisions;

        for (let index = 0; index < this.fields.length; index++) {
            this.fields[index]!.array = arrays[index]!;
        }
    }
}
