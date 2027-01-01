/** Default JSON supports only flat records of known primitive fields. */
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

export { flatRecord };
