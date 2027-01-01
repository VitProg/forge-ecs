# @forge-ecs/grid

[English](README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Changelog](CHANGELOG.md)

Discrete geometry and exclusive cell occupancy for placement and turn-based games. The package has no runtime dependencies. The application defines terrain, passability and movement costs.

## Place a footprint

```ts
import { createOccupancyGrid, footprintAt } from '@forge-ecs/grid';

const grid = createOccupancyGrid(6, 5);
const house = [
    [0, 0],
    [1, 0],
    [0, 1],
] as const;
const placed = grid.place('house', footprintAt(2, 1, house, 1));

if (placed) {
    console.log(placed.revision, placed.added);
}

console.log(grid.ownerAt(1, 1));
```

## Coordinates and owners

- `createOccupancyGrid(width, height)` or `new OccupancyGrid(width, height)` starts with all cells empty and revision zero. Dimensions must be positive safe integers, and their product must be a safe integer. Invalid dimensions throw `RangeError`.
- `cellIndex(width, height, x, y)` converts zero-based coordinates to the row-major index `y * width + x`, or returns `null` for invalid dimensions or coordinates outside the grid. Coordinates must be safe integers.
- `footprintAt(x, y, offsets, quarterTurns = 0)` rotates each `GridPoint` offset around the anchor and translates it. One positive turn maps `[dx, dy]` to `[-dy, dx]`. Negative turns are allowed. Non-safe integers and coordinate overflow throw `RangeError`. Grid bounds and occupancy are validated when placing the result.
- A `GridOwner` is a nonempty string or a safe integer. `ownerAt(x, y)` and `ownerAtIndex(index)` return that value or `null` for a free cell or an invalid location.

## Occupancy and revision

- `place(owner, footprint)` replaces the owner's entire footprint atomically. It returns a `GridChange` with `revision`, `added` and `removed` indices, or `null` if the footprint is empty, repeats a cell, crosses the boundary or overlaps another owner. An invalid owner also yields `null`.
- `remove(owner)` releases all cells owned by that owner. It returns the change or `null` when the owner has no occupied cells.
- `setOccupant(indices, owner)` claims just the listed indices. Pass `null` to clear them, including cells held by different owners. The whole operation returns `false` on an invalid owner, invalid or duplicate indices, or a claim conflicting with another owner. The grid remains unchanged on failure.
- Each successful operation that changes occupancy increments `revision` exactly once. Repeating an unchanged placement leaves the revision unchanged and returns empty change lists.

Run `corepack pnpm --filter @forge-ecs/grid example` from the repository root. The placement example rotates a building and rejects an overlap. The tactics example moves a unit while preserving another unit's occupancy.
