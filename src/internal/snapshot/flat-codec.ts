import type { Codec } from '../../descriptors.js';
import { record } from './schema.js';
import type { Snapshot } from './schema.js';

export type FlatSchema = ReadonlyMap<string, string>;

export function schemaOf(sample: unknown): FlatSchema {
    if (!record(sample)) {
        throw new Error('Explicit codec required for non-record data');
    }

    const schema = new Map<string, string>();

    for (const [key, value] of Object.entries(sample)) {
        if (value !== null && !['number', 'boolean', 'string'].includes(typeof value)) {
            throw new Error('Nested data requires explicit codec');
        }

        schema.set(key, value === null ? 'null' : typeof value);
    }

    return schema;
}

export function flat(value: unknown, sample: unknown): unknown {
    return checkFlat(value, schemaOf(sample));
}

export function checkFlat(value: unknown, schema: FlatSchema): object {
    if (!record(value) || schema.size !== Object.keys(value).length) {
        throw new Error('Snapshot fields mismatch');
    }

    for (const [key, expected] of schema) {
        const actual = value[key];

        if (
            !Object.hasOwn(value, key) ||
            (expected === 'null' ? actual !== null : typeof actual !== expected)
        ) {
            throw new Error('Snapshot field type mismatch');
        }

        if (typeof actual === 'number' && !Number.isFinite(actual)) {
            throw new Error('Snapshot number must be finite');
        }
    }

    return { ...value };
}

/** Explicit flat-record schema allows loading a snapshot into a completely new world without calling the factory. */
export function flatCodec<T extends object>(template: T): Codec<T> {
    const schema = schemaOf(template);

    return {
        write: (value) => {
            return checkFlat(value, schema);
        },
        read: (value) => {
            return checkFlat(value, schema) as T;
        },
    };
}

/** Serializes the existing version-one snapshot envelope without changing its JSON representation. */
export function serializeSnapshot(snapshot: Snapshot): string {
    return JSON.stringify(snapshot);
}
