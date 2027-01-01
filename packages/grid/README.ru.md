# @forge-ecs/grid

[English](README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Changelog](CHANGELOG.md)

Геометрия дискретной сетки и эксклюзивная занятость клеток для размещения объектов, тактики и симуляций. Правила проходимости и движения задаёт приложение.

## Установка

Node.js 22+

```sh
npm install @forge-ecs/grid
```

## Размещение и перемещение

```ts
import { createOccupancyGrid, footprintAt } from '@forge-ecs/grid';

const grid = createOccupancyGrid(6, 5);
const shape = [[0, 0], [1, 0], [0, 1]] as const;
const placed = grid.place('house', footprintAt(2, 1, shape, 1));
if (!placed) throw new Error('Placement failed');
console.log(grid.ownerAt(2, 1), placed.revision);
const conflict = grid.place('tower', [[2, 1]]);
console.log(conflict === null); // true
const moved = grid.place('house', footprintAt(4, 2, shape));
console.log(moved?.added, grid.remove('house')?.removed);
```

## Модель данных

Ограничения и ошибки

## API

| API | Поведение |
| --- | --- |
| `createOccupancyGrid(width, height)` / `new OccupancyGrid(width, height)` | Создаёт пустую сетку с ревизией 0. |
| `cellIndex(width, height, x, y)` | Возвращает индекс или `null` при неверных данных. |
| `footprintAt(x, y, offsets, quarterTurns = 0)` | Поворачивает смещения вокруг опорной клетки и переносит их. Один поворот преобразует `[dx, dy]` в `[-dy, dx]`; допустимы отрицательные повороты. |
| `width`, `height`, `revision` | Читает размеры и ревизию занятости. |
| `ownerAt(x, y)` / `ownerAtIndex(index)` | Возвращает владельца или `null` для свободной или неверной позиции. |
| `place(owner, footprint)` | Атомарно заменяет весь след. Возвращает `GridChange` или `null` при неверном владельце, пустом следе, повторах, выходе за границы или конфликте. |
| `setOccupant(indices, owner)` | Занимает указанные индексы, `null` освобождает их, включая клетки разных владельцев. Возвращает `false` при неверных или повторных индексах, неверном владельце или конфликте. |
| `remove(owner)` | Освобождает весь след владельца и возвращает изменение или `null`, если следа нет. Ревизия растёт один раз при изменении и сохраняется при повторе. |

## У клетки не более одного владельца. Владелец — непустая строка или безопасное целое число. Координаты начинаются с нуля. Индекс вычисляется как `y * width + x`. `GridPoint` — кортеж `[x, y]` только для чтения. `GridChange` содержит `revision` и массивы индексов `added`, `removed`.

Размеры должны быть положительными безопасными целыми числами, их произведение также должно быть безопасным. Конструктор выбрасывает `RangeError` при неверных размерах. `footprintAt` выбрасывает `RangeError` при недопустимых координатах, смещениях, поворотах или переполнении. Неудачное размещение сохраняет сетку. Проходимость, поиск пути и сохранение реализует приложение.
