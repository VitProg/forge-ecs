import { createOccupancyGrid, footprintAt } from '@forge-ecs/grid';

/** Размещение повёрнутого здания с проверкой конфликтов. */
const grid = createOccupancyGrid(6, 5);
const house = [
    [0, 0],
    [1, 0],
    [0, 1],
] as const;
const placed = grid.place('house', footprintAt(2, 1, house, 1));

if (!placed || grid.ownerAt(1, 1) !== 'house') {
    throw new Error('Placement failed');
}

if (
    grid.place('tower', [
        [1, 1],
        [2, 1],
    ]) !== null
) {
    throw new Error('Overlap accepted');
}

console.log('Placement', placed);
