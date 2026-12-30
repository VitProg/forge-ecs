# @forge-ecs/spatial

Небольшой uniform hash grid в 2D для поиска ближайших врагов, предметов и других точечных сущностей в мире ForgeECS.

## Установка

```sh
pnpm add @forge-ecs/core @forge-ecs/spatial
```

## Быстрый старт

```ts
import { F32, createWorld, numericComponent, tag } from '@forge-ecs/core';
import { createSpatialIndex } from '@forge-ecs/spatial';

const Position = numericComponent({
    x: F32,
    y: F32,
});
const Hostile = tag({ name: 'Hostile' });

const ecs = createWorld();

ecs.types
    .component(Position)
    .tag(Hostile);

const spatial = createSpatialIndex(ecs, {
    position: Position,
    readPosition(position) {
        return position;
    },
    cellSize: 8,
});

ecs.initialize();
const drone = ecs
    .newEntity()
    .set(Position, { x: 4, y: 3 })
    .setTag(Hostile);

spatial.updateMany([drone]);

const nearby = spatial.queryRadius({ x: 0, y: 0 }, 6, {
    allTags: [Hostile],
});
const nearest = spatial.nearest({ x: 0, y: 0 }, 20, {
    allTags: [Hostile],
});
const found = spatial.anyInRadius({ x: 0, y: 0 }, 6);
const reusableNearby = spatial.queryRadiusInto({ x: 0, y: 0 }, 6, []);

if (nearby[0] !== drone || nearest !== drone || !found || reusableNearby[0] !== drone) {
    throw new Error('Spatial lookup failed.');
}

spatial.dispose();
ecs.dispose();
```

`createSpatialIndex` получает `ComponentDef` позиции и типизированный reader. После перемещения вызывайте `update(entity)`. При удалении сущности вызовите `remove(entity)`. Пакет не наблюдает изменения полей компонента.

Удаление компонента позиции само по себе не удаляет кэшированную запись. Вызовите `remove(entity)`, если сущность должна перестать участвовать в пространственных запросах. Пока сущность не удалена из мира или из индекса, запросы используют её последнюю проиндексированную позицию.

`updateMany(entities)` обновляет перечисленные сущности по порядку и сохраняет записи, пропущенные в iterable. Поэтому метод подходит для подвижного поднабора. Операция инкрементальная, не атомарная. Если iterable или чтение позиции выбросит ошибку, более ранние обновления сохранятся, а оставшиеся сущности не будут обработаны. Для полной перестройки сначала вызовите `clear()`, затем `updateMany()`.

## Числовые компоненты

`numericComponent({ x: F32, y: F32 })` работает с тем же API индекса, как показано в примере выше. `Entity.read()` возвращает живое read-only представление числовой записи, связанное с typed columns. Индекс читает две координаты и сохраняет их в собственной записи при `update`, поэтому reader может сразу вернуть `position`. Индекс пока читает позиции через `Entity.read` для каждой сущности, в том числе в `updateMany`. Bulk-чтение typed columns не выполняется. После изменения `entity.ref(Position)` вызовите `spatial.update(entity)`. `F32` хранится с точностью `Float32Array`, `F64` — `Float64Array`. Обычный компонент, созданный через `component()`, тоже поддерживается.

Запускаемый пример: [spatial-search.ts](examples/spatial-search.ts).

## Семантика запросов

- Индекс хранит центры точек в 2D, граница радиуса включена.
- `queryRadius` возвращает новый принадлежащий вызывающему массив `Entity[]`. Порядок не определён, последующие запросы массив не переиспользуют.
- `queryRadiusInto` очищает и заполняет переданный массив точными совпадениями по радиусу. `queryCandidatesInto` записывает broadphase-кандидатов из ячеек в квадрате границ радиуса. Кандидат может находиться вне круга, поэтому при необходимости вызывающая сторона выполняет точную проверку. Оба метода учитывают `allTags` и `exclude`, возвращают переданный массив. Содержимое отражает сущности, разрешённые во время вызова, и не обновляется после него. Повторное использование массива заменяет предыдущее содержимое.
- `nearest(point, maxRadius)` возвращает одну ближайшую живую сущность в пределах радиуса или `undefined`. Выбор при равной дистанции не гарантируется.
- `allTags` использует существующие ForgeECS tags. У сущности должны быть все перечисленные tags.
- `exclude` исключает точную identity сущности с world, epoch, id и generation.
- `maxCellsPerQuery` ограничивает число ячеек в прямоугольной области запроса. Конечный default — 16 384 ячейки как защитная политика, не гарантия производительности. При превышении лимита возникает `RangeError`, частичный ответ не возвращается.
- Входные координаты и радиус должны быть конечными числами. Отрицательный радиус и небезопасные координаты ячейки отклоняются. Для отрицательных позиций используется `Math.floor`.

Это не physics broadphase. Индекс не проверяет пересечение дисков сущностей. Broadphase-запросы используют ячейки центров точек и пропускают точную проверку расстояния до круга.

## Время жизни

Зарегистрируйте component и tags до `ecs.initialize()`. Индекс не регистрирует типы и системы за приложение. После изменения позиции вызовите `update`. После `ecs.reset()` или загрузки snapshot вызовите `clear()` и заново добавьте сущности в индекс. Пакет не устанавливает reset/load hook.

Вызовите `spatial.dispose()` до закрытия мира, когда индекс больше не нужен. Он очищает записи. Все дальнейшие операции индекса выбрасывают `Error`.

## Стоимость и ограничения

Запрос обходит пересекающиеся ячейки и записи внутри них. Плотная ячейка может привести к обходу почти всего индекса. Большой радиус покрывает много ячеек и ограничивается через `maxCellsPerQuery`. Фиксированное время кадра или ёмкость не обещаются.

## Разработка

```sh
pnpm --filter @forge-ecs/spatial typecheck
pnpm --filter @forge-ecs/spatial test
pnpm --filter @forge-ecs/spatial example
```
