import {
    createOccupancyGrid,
    cellIndex,
    footprintAt,
    type GridChange,
    type GridPoint,
} from '@forge-ecs/grid';

const grid = createOccupancyGrid(4, 4);
const offsets: readonly GridPoint[] = [
    [0, 0],
    [1, 0],
];
const change: GridChange | null = grid.place(1, footprintAt(1, 1, offsets, 1));
const index: number | null = cellIndex(4, 4, 1, 1);

if (index !== null) {
    grid.setOccupant([index], 1);
}

void change;
