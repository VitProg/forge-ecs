# @forge-ecs/grid

[English](README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Changelog](CHANGELOG.md)

Discrete grid geometry and exclusive cell occupancy for placement, tactics and simulations. Your application supplies terrain and movement rules.

## Install

Node.js 22+

```sh
npm install @forge-ecs/grid
```

## Place and move a footprint

```ts
import { createOccupancyGrid, footprintAt } from '@forge-ecs/grid';

const grid = createOccupancyGrid(6, 5);
const shape = [
    [0, 0],
    [1, 0],
    [0, 1],
] as const;
const placed = grid.place('house', footprintAt(2, 1, shape, 1));

if (!placed) {
    throw new Error('Placement failed');
}

console.log(grid.ownerAt(2, 1), placed.revision);
const conflict = grid.place('tower', [[2, 1]]);

console.log(conflict === null); // true
const moved = grid.place('house', footprintAt(4, 2, shape));

console.log(moved?.added, grid.remove('house')?.removed);
```

## Data model

Limits and errors

## API

| API                                                                       | Behavior                                                                                                                                                    |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createOccupancyGrid(width, height)` / `new OccupancyGrid(width, height)` | Create an empty grid at revision 0.                                                                                                                         |
| `cellIndex(width, height, x, y)`                                          | Returns an index or `null` for invalid input.                                                                                                               |
| `footprintAt(x, y, offsets, quarterTurns = 0)`                            | Rotates offsets around an anchor and translates them. One turn maps `[dx, dy]` to `[-dy, dx]`; negative turns are allowed.                                  |
| `width`, `height`, `revision`                                             | Read grid dimensions and occupancy revision.                                                                                                                |
| `ownerAt(x, y)` / `ownerAtIndex(index)`                                   | Returns the owner or `null` for a free or invalid location.                                                                                                 |
| `place(owner, footprint)`                                                 | Atomically replaces the entire footprint. Returns `GridChange` or `null` for invalid owners, empty or duplicate cells, out-of-bounds cells or conflicts.    |
| `setOccupant(indices, owner)`                                             | Claims listed indices; `null` clears them, including cells of different owners. Returns `false` on invalid or duplicate indices, invalid owner or conflict. |
| `remove(owner)`                                                           | Releases the owner's entire footprint and returns a change, or `null` if absent. A real change increments revision once; a no-op does not.                  |

## A cell has at most one owner. Owners are nonempty strings or safe integers. Coordinates start at zero. Indices use `y * width + x`. `GridPoint` is a readonly `[x, y]` tuple. A `GridChange` contains `revision`, `added` and `removed` index arrays.

Positive safe integer dimensions and a safe integer area are required. Invalid dimensions throw `RangeError` in the constructor. Coordinate and offset overflow or noninteger turns in `footprintAt` throw `RangeError`. Placement failures leave the grid unchanged. Terrain, pathfinding and persistence belong to the application.
