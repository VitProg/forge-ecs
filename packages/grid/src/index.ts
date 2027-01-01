/** Integer coordinates of a grid cell. */
export type GridPoint = readonly [x: number, y: number];
/** Identifier of the exclusive occupancy owner. */
export type GridOwner = string | number;
/** Occupancy changes after an atomic operation. */
export interface GridChange {
    readonly revision: number;
    readonly added: readonly number[];
    readonly removed: readonly number[];
}

function dimensionsValid(width: number, height: number): boolean {
    return (
        Number.isSafeInteger(width) &&
        Number.isSafeInteger(height) &&
        width > 0 &&
        height > 0 &&
        Number.isSafeInteger(width * height)
    );
}

function ownerValid(owner: unknown): owner is GridOwner {
    return (
        (typeof owner === 'string' && owner.length > 0) ||
        (typeof owner === 'number' && Number.isSafeInteger(owner))
    );
}

/** Returns the cell index or null for invalid dimensions or coordinates. */
export function cellIndex(
    width: number,
    height: number,
    x: number,
    y: number,
): number | null {
    if (
        !dimensionsValid(width, height) ||
        !Number.isSafeInteger(x) ||
        !Number.isSafeInteger(y) ||
        x < 0 ||
        y < 0 ||
        x >= width ||
        y >= height
    ) {
        return null;
    }

    return y * width + x;
}

/** Rotates offsets by an integer number of quarter turns around the anchor cell. */
export function footprintAt(
    x: number,
    y: number,
    offsets: readonly GridPoint[],
    quarterTurns = 0,
): GridPoint[] {
    if (
        !Number.isSafeInteger(x) ||
        !Number.isSafeInteger(y) ||
        !Number.isSafeInteger(quarterTurns)
    ) {
        throw new RangeError('Coordinates and quarterTurns must be safe integers');
    }

    const turns = ((quarterTurns % 4) + 4) % 4;

    return offsets.map(([startX, startY]) => {
        if (!Number.isSafeInteger(startX) || !Number.isSafeInteger(startY)) {
            throw new RangeError('Offsets must be safe integers');
        }

        let dx = startX;
        let dy = startY;

        for (let i = 0; i < turns; i++) {
            [dx, dy] = [-dy, dx];
        }

        const nx = x + dx;
        const ny = y + dy;

        if (!Number.isSafeInteger(nx) || !Number.isSafeInteger(ny)) {
            throw new RangeError('Coordinate overflow');
        }

        return [nx, ny] as const;
    });
}

/** Stores exclusive occupancy without movement rules or game data. */
export class OccupancyGrid {
    private readonly cells = new Map<number, GridOwner>();

    private readonly owners = new Map<GridOwner, Set<number>>();

    private currentRevision = 0;

    constructor(
        readonly width: number,
        readonly height: number,
    ) {
        if (!dimensionsValid(width, height)) {
            throw new RangeError('Invalid grid dimensions');
        }
    }

    /** The revision changes once per actual occupancy change. */
    get revision(): number {
        return this.currentRevision;
    }

    /** Returns the owner of an index, or null for a free or invalid index. */
    ownerAtIndex(index: number): GridOwner | null {
        return this.validIndex(index) ? (this.cells.get(index) ?? null) : null;
    }

    /** Returns the cell owner, or null outside the grid or for a free cell. */
    ownerAt(x: number, y: number): GridOwner | null {
        const index = cellIndex(this.width, this.height, x, y);

        return index === null ? null : this.ownerAtIndex(index);
    }

    /** Occupies or clears the listed cells atomically. Cells owned by others cannot be occupied. */
    setOccupant(indices: readonly number[], owner: GridOwner | null): boolean {
        if (owner !== null && !ownerValid(owner)) {
            return false;
        }

        const unique = new Set<number>();

        for (const index of indices) {
            if (!this.validIndex(index) || unique.has(index)) {
                return false;
            }

            const current = this.cells.get(index);

            if (owner !== null && current !== undefined && current !== owner) {
                return false;
            }

            unique.add(index);
        }

        let changed = false;

        for (const index of unique) {
            const current = this.cells.get(index);

            if ((current ?? null) === owner) {
                continue;
            }

            if (current !== undefined) {
                const previous = this.owners.get(current)!;

                previous.delete(index);

                if (!previous.size) {
                    this.owners.delete(current);
                }

                this.cells.delete(index);
            }

            if (owner !== null) {
                this.cells.set(index, owner);
                let owned = this.owners.get(owner);

                if (!owned) {
                    this.owners.set(owner, (owned = new Set()));
                }

                owned.add(index);
            }

            changed = true;
        }

        if (changed) {
            this.currentRevision++;
        }

        return true;
    }

    /** Atomically replaces the owner footprint. Returns null without changes on conflict. */
    place(owner: GridOwner, footprint: readonly GridPoint[]): GridChange | null {
        if (!ownerValid(owner) || !footprint.length) {
            return null;
        }

        const next = new Set<number>();

        for (const [x, y] of footprint) {
            const index = cellIndex(this.width, this.height, x, y);

            if (index === null || next.has(index)) {
                return null;
            }

            const current = this.cells.get(index);

            if (current !== undefined && current !== owner) {
                return null;
            }

            next.add(index);
        }

        const previous = this.owners.get(owner) ?? new Set<number>();
        const removed = [...previous].filter((index) => {
            return !next.has(index);
        });
        const added = [...next].filter((index) => {
            return !previous.has(index);
        });

        if (removed.length) {
            this.setOccupant(removed, null);
        }

        if (added.length) {
            this.setOccupant(added, owner);
        }

        // The public placement operation has one revision even when both groups change.
        if (removed.length && added.length) {
            this.currentRevision--;
        }

        return { revision: this.revision, added, removed };
    }

    /** Releases the entire owner footprint while preserving other owners. */
    remove(owner: GridOwner): GridChange | null {
        const previous = this.owners.get(owner);

        if (!previous) {
            return null;
        }

        const removed = [...previous];

        this.setOccupant(removed, null);

        return { revision: this.revision, added: [], removed };
    }

    private validIndex(index: number): boolean {
        return (
            Number.isSafeInteger(index) && index >= 0 && index < this.width * this.height
        );
    }
}

/** Creates a grid with empty occupancy. */
export function createOccupancyGrid(width: number, height: number): OccupancyGrid {
    return new OccupancyGrid(width, height);
}
