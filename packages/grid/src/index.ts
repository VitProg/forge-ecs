/** Целочисленная координата клетки в сетке. */
export type GridPoint = readonly [x: number, y: number];
/** Идентификатор владельца эксклюзивной занятости. */
export type GridOwner = string | number;
/** Изменение занятости после атомарной операции. */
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

/** Возвращает индекс клетки или null при неверных размерах и координатах. */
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

/** Поворачивает смещения на целое число четвертей оборота вокруг опорной клетки. */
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

/** Хранит эксклюзивную занятость без правил проходимости и игровых данных. */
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

    /** Ревизия меняется один раз при фактическом изменении занятости. */
    get revision(): number {
        return this.currentRevision;
    }

    /** Возвращает владельца индекса или null для свободной клетки и неверного индекса. */
    ownerAtIndex(index: number): GridOwner | null {
        return this.validIndex(index) ? (this.cells.get(index) ?? null) : null;
    }

    /** Возвращает владельца клетки или null за границами и на свободной клетке. */
    ownerAt(x: number, y: number): GridOwner | null {
        const index = cellIndex(this.width, this.height, x, y);

        return index === null ? null : this.ownerAtIndex(index);
    }

    /** Занимает или очищает перечисленные клетки атомарно. Чужую занятость занять нельзя. */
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

    /** Атомарно заменяет весь след владельца. При конфликте возвращает null без изменений. */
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

        // Публичная операция размещения имеет одну ревизию, даже если изменены обе группы.
        if (removed.length && added.length) {
            this.currentRevision--;
        }

        return { revision: this.revision, added, removed };
    }

    /** Освобождает весь след владельца, сохраняя занятость остальных. */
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

/** Создаёт сетку с пустой занятостью. */
export function createOccupancyGrid(width: number, height: number): OccupancyGrid {
    return new OccupancyGrid(width, height);
}
