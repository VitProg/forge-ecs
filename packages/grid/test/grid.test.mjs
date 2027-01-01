import test from 'node:test';
import assert from 'node:assert/strict';
import { cellIndex, createOccupancyGrid, footprintAt } from '../dist/src/index.js';

test('координаты, размеры и повороты', () => {
    assert.equal(cellIndex(6, 5, 2, 1), 8);

    for (const [w, h, x, y] of [
        [0, 5, 0, 0],
        [6, 5, -1, 0],
        [6, 5, 6, 0],
        [6, 5, 1.5, 0],
        [Infinity, 5, 0, 0],
    ]) {
        assert.equal(cellIndex(w, h, x, y), null);
    }

    assert.throws(() => {
        return createOccupancyGrid(1.5, 2);
    }, RangeError);
    assert.deepEqual(
        footprintAt(
            2,
            1,
            [
                [0, 0],
                [1, 0],
                [0, 1],
            ],
            1,
        ),
        [
            [2, 1],
            [2, 2],
            [1, 1],
        ],
    );
    assert.deepEqual(footprintAt(2, 1, [[1, 0]], -1), [[2, 0]]);
    assert.throws(() => {
        return footprintAt(0, 0, [[0.2, 0]]);
    }, RangeError);
    assert.throws(() => {
        return footprintAt(0, 0, [], 0.5);
    }, RangeError);
    assert.throws(() => {
        return footprintAt(Number.MAX_SAFE_INTEGER, 0, [[1, 0]]);
    }, RangeError);
});

test('размещение здания атомарно проверяет границы и пересечения', () => {
    const grid = createOccupancyGrid(6, 5);
    const house = footprintAt(
        2,
        1,
        [
            [0, 0],
            [1, 0],
            [0, 1],
        ],
        1,
    );
    const change = grid.place('house', house);

    assert.deepEqual(
        [...change.added].sort((a, b) => {
            return a - b;
        }),
        [7, 8, 14],
    );
    assert.equal(grid.revision, 1);
    assert.equal(
        grid.place('tower', [
            [1, 1],
            [2, 1],
        ]),
        null,
    );
    assert.equal(
        grid.place(
            'house',
            footprintAt(
                0,
                0,
                [
                    [0, 0],
                    [1, 0],
                    [0, 1],
                ],
                1,
            ),
        ),
        null,
    );
    assert.equal(
        grid.place('house', [
            [1, 1],
            [1, 1],
        ]),
        null,
    );
    assert.equal(grid.revision, 1);
    assert.equal(grid.ownerAt(1, 1), 'house');
    assert.equal(grid.remove('house').removed.length, 3);
    assert.equal(grid.ownerAt(1, 1), null);
    assert.equal(grid.remove('house'), null);
});

test('тактика переносит юнита за одну ревизию и сохраняет остальных', () => {
    const grid = createOccupancyGrid(8, 8);

    grid.place('a', [[2, 2]]);
    grid.place('b', [[3, 2]]);
    const revision = grid.revision;

    assert.equal(grid.place('a', [[3, 2]]), null);
    assert.equal(grid.revision, revision);
    assert.deepEqual(grid.place('a', [[2, 3]]), {
        revision: revision + 1,
        added: [26],
        removed: [18],
    });
    assert.equal(grid.ownerAt(2, 2), null);
    assert.equal(grid.ownerAt(3, 2), 'b');
    assert.deepEqual(grid.place('a', [[2, 3]]), {
        revision: revision + 1,
        added: [],
        removed: [],
    });
});

test('поштучная занятость поддерживает частичную очистку и откат при конфликте', () => {
    const grid = createOccupancyGrid(4, 4);

    assert.equal(grid.setOccupant([0, 1], 0), true);
    assert.equal(grid.setOccupant([2], 'b'), true);
    const revision = grid.revision;

    assert.equal(grid.setOccupant([3, 2], 0), false);
    assert.equal(grid.ownerAtIndex(3), null);
    assert.equal(grid.setOccupant([0, 0], null), false);
    assert.equal(grid.setOccupant([16], null), false);
    assert.equal(grid.setOccupant([1, 2], null), true);
    assert.equal(grid.revision, revision + 1);
    assert.deepEqual(grid.remove(0).removed, [0]);
    assert.equal(grid.ownerAtIndex(0), null);
    assert.equal(grid.setOccupant([], NaN), false);
});
