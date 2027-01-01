# @forge-ecs/crowd

[История изменений](CHANGELOG.ru.md)

Локальное разведение движущихся сущностей для ForgeECS. Пакет читает общий числовой `Position` из `@forge-ecs/movement` и использует переиспользуемый broadphase-буфер `@forge-ecs/spatial`.

## Установка

```sh
pnpm add @forge-ecs/core @forge-ecs/movement @forge-ecs/spatial @forge-ecs/crowd
```

## Быстрый старт

```ts
import { createWorld } from '@forge-ecs/core';
import { Position } from '@forge-ecs/movement';
import { CrowdBody, createCrowdResolver, registerCrowdTypes } from '@forge-ecs/crowd';

const world = createWorld();

world.types.component(Position);
registerCrowdTypes(world);
world.initialize();

const agent = world.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(CrowdBody, { radius: 0.2, personalClearance: 0.08, priority: 1 });
const crowd = createCrowdResolver(world, {
    cellSize: 1,
    maxBodyRadius: 0.5,
    maxPersonalClearance: 0.3,
});

crowd.sync([agent]);
const result = crowd.resolve(agent, {
    desiredMovement: { x: 0.1, y: 0 },
    maxLateralAdjustment: 0.1,
});
const position = agent.ref(Position);

position.x += result.movement.x;
position.y += result.movement.y;
crowd.update(agent);

crowd.dispose();
world.dispose();
```

## Движение и порядок

`resolve` читает актуальные ECS-компоненты `Position` и `CrowdBody`, затем возвращает разрешённый вектор перемещения. Метод не записывает `Position` и не запускает исполнение пути. Обрабатывайте сущности в детерминированном порядке, применяйте каждый результат владельцем движения или пути и сразу вызывайте `crowd.update(entity)` до разрешения следующей сущности. Так применённая ECS-позиция сразу попадает в общий spatial index. `orderByCrowdPriority` сортирует по убыванию `CrowdBody.priority`, затем по локальному ID сущности.

`CrowdBody.radius` и `personalClearance` — авторитетные размеры участников. Ограничения `maxBodyRadius` и `maxPersonalClearance` задают предел broadphase-поиска. Превышение лимита приводит к ошибке. Опциональный коридор задаёт начало, касательную, полуширину и предел бокового смещения. Если сущность уже находится за безопасной границей, каждое принятое движение может постепенно вернуть её к коридору. Телепортации внутрь не происходит.

После выбора боковой стороны resolver сохраняет её для точной генерации сущности. Небольшие изменения позиции не переключают сторону без необходимости, но сторона может смениться, если на сохранённой стороне нет безопасного кандидата. `corridor.preferredSide` явно задаёт сторону для запроса и обходит сохранённый выбор. `clear`, `sync`, `remove` и `dispose` очищают соответствующий производный выбор. Эта локальная hysteresis снижает колебания стороны, но не гарантирует разрешение каждого затора.

`blockedReason` принимает `none`, `neighbor`, `corridor` или `zero-movement`. Значение показывает, почему локальный запрос был принят или остановлен. Пакет не обещает, что любая геометрическая ловушка со временем разрешится.

`createCrowdProgressObserver(world, { stuckAfterSeconds })` может наблюдать фактическое смещение ECS-позиции после шага владельца движения. Для непрерывного отсутствия прогресса он один раз выдаёт `CrowdStuckObservation` с точным GID сущности. Порог `minimumProgressDistance` задаёт, какое фактическое смещение сбрасывает интервал застоя. Это только сигнал. Вызывающий код сам решает, подождать ли, пересмотреть маршрут или попробовать другой безопасный запрос. Observer не обходит resolver, corridor или swept collision checks. При удалении сущности вызовите `remove`, после rebasing живого мира — `reset`, при смене набора — `clear`, при завершении мира — `dispose`.

## Индекс и места ожидания

`sync(entities)` полностью перестраивает членство, `update(entity)` вызывается после применения нового положения, а `remove(entity)` — когда сущность перестаёт участвовать. `sync` очищает индекс до обхода и при ошибке обхода или проверки может оставить его частично заполненным. В обычных тиках обновляйте только изменившиеся сущности, чтобы не перестраивать весь индекс. `clear` очищает позиции, `dispose` закрывает resolver.

`createStableSlotAllocator(world)` выдаёт стабильные целые слоты точным живым identity сущностей одного мира. Устаревшие владельцы очищаются при выдаче и чтении слота либо через `pruneStale`. `stableSlotPosition` переводит слот в точку вдоль заданной касательной. Слоты — производные данные, авторитетной остаётся ECS-позиция.

Spatial index и резервирования слотов существуют только во время выполнения и не восстанавливаются из ECS snapshot. После reset или загрузки snapshot создайте resolver заново и заполните индекс. Если приложению нужно сохранять места ожидания, оно хранит собственный компонент назначения и восстанавливает по нему резервирования.

`CrowdBody` имеет версионированный stable ID, поэтому числовые радиус, clearance и priority сохраняются через `World.save()`/`World.load()`. Spatial-буферы и резервирования слотов остаются производными runtime-данными и перестраиваются отдельно.

Запускаемые примеры: [crowd-separation.ts](examples/crowd-separation.ts) и [crowd-stuck-recovery.ts](examples/crowd-stuck-recovery.ts). Второй запускается командой `pnpm --filter @forge-ecs/crowd example:stuck` и показывает длительную блокировку, сигнал observer и продолжение движения после удаления препятствия вызывающим кодом.

## Разработка

```sh
pnpm --filter @forge-ecs/crowd typecheck
pnpm --filter @forge-ecs/crowd test
pnpm --filter @forge-ecs/crowd example
```
