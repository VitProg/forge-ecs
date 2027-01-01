import { createOccupancyGrid } from '@forge-ecs/grid';

/** Перемещение бойца с сохранением занятой клетки другого бойца. */
const grid = createOccupancyGrid(8, 8);

grid.place('a', [[2, 2]]);
grid.place('b', [[3, 2]]);

if (grid.place('a', [[3, 2]]) !== null) {
    throw new Error('Occupied move accepted');
}

const move = grid.place('a', [[2, 3]]);

if (!move || grid.ownerAt(3, 2) !== 'b' || grid.ownerAt(2, 2) !== null) {
    throw new Error('Move failed');
}

console.log('Move', move);
