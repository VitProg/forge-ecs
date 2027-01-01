# Пространственный индекс

[История изменений](changelog/spatial.md)

`@forge-ecs/spatial` добавляет uniform hash grid в 2D для поиска ближайших врагов, предметов и других точечных сущностей. Пакет привязан к одному `World`, читает координаты из типизированного компонента и хранит generation-safe identity сущностей.

## Установка

```sh
pnpm add @forge-ecs/core @forge-ecs/spatial
```

## Создание индекса

Зарегистрируйте компонент и tags до `ecs.initialize()`. Пакет не регистрирует их за мир.

```ts
import { F32, createWorld, numericComponent, tag } from '@forge-ecs/core';
import { createSpatialIndex } from '@forge-ecs/spatial';

const Position = numericComponent({
    x: F32,
    y: F32,
});
const Hostile = tag({ name: 'Hostile' });
const Pickup = tag({ name: 'Pickup' });

const ecs = createWorld();

ecs.types
    .component(Position)
    .tag(Hostile)
    .tag(Pickup);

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
const crate = ecs
    .newEntity()
    .set(Position, { x: 11, y: 2 })
    .setTag(Pickup);

spatial.update(drone);
spatial.update(crate);
```

`readPosition` получает `Readonly<T>` и возвращает `{ x, y }`. Он вызывается один раз при `update`. Если reader выбрасывает ошибку или возвращает невалидные координаты, предыдущая корректная запись остаётся в индексе. Reader должен быть синхронным и не вызывать методы того же индекса.

## Числовые компоненты

`numericComponent({ x: F32, y: F32 })` работает с тем же API индекса, как показано в примере выше. `Entity.read()` возвращает живое read-only представление числовой записи, связанное с typed columns. Индекс читает две координаты и сохраняет их в собственной записи при `update`, поэтому reader может сразу вернуть `position`. Индекс обновляет одну сущность за вызов и не использует `forEachColumns` для bulk update. После изменения `entity.ref(Position)` вызовите `spatial.update(entity)`. `F32` хранится с точностью `Float32Array`, `F64` — `Float64Array`. Обычный компонент, созданный через `component()`, тоже поддерживается.

Запускаемый пример: [spatial-search.ts](https://github.com/VitProg/forge-ecs/blob/main/packages/spatial/examples/spatial-search.ts).

## Поиск центров точек

```ts
const hostiles = spatial.queryRadius({ x: 0, y: 0 }, 6, {
    allTags: [Hostile],
});
const closestPickup = spatial.nearest({ x: 0, y: 0 }, 20, {
    allTags: [Pickup],
});
const anyHostile = spatial.anyInRadius({ x: 0, y: 0 }, 12, {
    allTags: [Hostile],
});
```

Радиус включительный, точка на границе входит в результат. Нулевой радиус находит запись в той же точке. `allTags` — фильтр all-of, на живой сущности должны присутствовать все core `TagDef` из списка. `exclude` пропускает одну точную identity сущности.

Каждый вызов `queryRadius` возвращает новый массив. Порядок результата не гарантируется. `nearest` возвращает ближайшую сущность внутри `maxRadius` либо `undefined`. Выбор между сущностями с равной дистанцией не обещан. Для расстояния используется `Math.hypot`, поэтому вычисление не переполняется при возведении больших конечных координат в квадрат.

Индекс хранит только центры точек. Радиусы столкновения и пересечение дисков не проверяются.

## Синхронизация индекса

Пакет не наблюдает запись в поле вроде `entity.ref(Position).x = value`. После перемещения вызывайте `spatial.update(entity)`. При удалении сущности вызовите `spatial.remove(entity)`. Удаление сравнивает полную identity world/epoch/id/generation, поэтому stale wrapper не удалит новую сущность, занявшую тот же слот.

Запросы разрешают сохранённый `EntityGID` через bound world и пропускают stale записи. `World.reset()` меняет epoch и сохраняет зарегистрированные системы и ресурсы. После reset или snapshot load индекс перестраивается явно:

```ts
import { all } from '@forge-ecs/core';

spatial.clear();

for (const entity of ecs.query(all(Position))) {
    spatial.update(entity);
}
```

Во время rebuild приложение может применить собственное правило включения сущностей. Пакет не устанавливает reset/load hook или полную sync system. Вызовите `spatial.dispose()` до закрытия мира. Он очищает записи, а дальнейшие операции индекса выбрасывают `Error`. Автоматического dispose callback на world нет.

## Границы и стоимость

`cellSize` должен быть положительным конечным числом. Координаты, радиусы и рассчитанные cell coordinates должны оставаться в безопасном числовом диапазоне. Для отрицательных координат используется `Math.floor(coord / cellSize)`.

`maxCellsPerQuery` ограничивает число ячеек в прямоугольной области запроса. Default — 16 384 как конечная защитная политика, не измеренный порог скорости. Если лимит превышен, query выбрасывает `RangeError` без частичного результата.

Стоимость зависит от количества посещённых ячеек и записей в них. Плотная ячейка может приблизить работу к полному обходу. Синхронизация в этой версии ручная. Полная ECS query sync system стоила бы O(N) за tick и не входит в пакет.

## Проверки пакета

```sh
pnpm --filter @forge-ecs/spatial typecheck
pnpm --filter @forge-ecs/spatial test
pnpm --filter @forge-ecs/spatial example
```

[Исходный код](https://github.com/VitProg/forge-ecs/tree/main/packages/spatial) · [README пакета](https://github.com/VitProg/forge-ecs/tree/main/packages/spatial/README.ru.md)

## Обновление группы и переиспользуемые результаты

updateMany(entities) обновляет переданный набор по порядку и сохраняет остальные записи. Это удобный групповой вызов обычного update, а не автоматическое отслеживание ECS или прямой проход по числовым колонкам. Если итератор или чтение позиции завершатся ошибкой, уже обработанные сущности останутся обновлёнными.

queryRadiusInto(center, radius, target, options) очищает и заполняет ваш массив точными совпадениями. queryCandidatesInto использует те же фильтры тегов и exclude, но возвращает кандидатов ячеек без проверки точного расстояния: вызывающий код выполняет свою геометрическую проверку. Порядок такого буфера не следует считать сортировкой по расстоянию.

Индекс хранит последнее опубликованное положение. После изменения координат вызовите update или updateMany. Удаление самого компонента позиции не удаляет запись автоматически — используйте remove; уничтоженные сущности отфильтровываются по точной идентичности.
