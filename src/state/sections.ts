import type { SectionName, SectionRecord } from './internal.js';

/** Checks a 32-bit mask while allowing its unsigned representation. */
function mask32(value: number): number {
    if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
        throw new RangeError('Dirty mask must fit 32 bits');
    }

    return value >>> 0;
}

/** Validates named one-bit sections and computes the aggregate mask. */
export function createSectionMasks(sections: SectionRecord): {
    readonly masks: ReadonlyMap<string, number>;
    readonly all: number;
} {
    const masks = new Map<string, number>();
    let all = 0;

    for (const [name, rawMask] of Object.entries(sections)) {
        const mask = mask32(rawMask);

        if (
            name.length === 0 ||
            mask === 0 ||
            (mask & (mask - 1)) !== 0 ||
            (all & mask) !== 0
        ) {
            throw new RangeError('Dirty sections must be unique one-bit masks');
        }

        masks.set(name, mask);
        all = (all | mask) >>> 0;
    }

    if (all === 0) {
        throw new RangeError('State requires at least one dirty section');
    }

    return { masks, all };
}

/** Converts typed section names to a validated mask. */
export function sectionMask<Sections extends SectionRecord>(
    names: readonly SectionName<Sections>[] | undefined,
    masks: ReadonlyMap<string, number>,
    all: number,
): number {
    if (names === undefined) {
        return all;
    }

    if (names.length === 0) {
        throw new RangeError('At least one dirty section is required');
    }

    let result = 0;

    for (const name of names) {
        const mask = masks.get(name);

        if (mask === undefined) {
            throw new RangeError('Unknown dirty section');
        }

        result = (result | mask) >>> 0;
    }

    return result;
}
