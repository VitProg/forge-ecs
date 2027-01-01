# Разведение участников движения

[История изменений](changelog/crowd.md)

Помогает близким сущностям двигаться рядом и занимать устойчивые места ожидания. Использует общий пространственный индекс и числовой Position; подходит для пешеходов, очередей и локального обхода соседей.

## Установка

```sh
pnpm add @forge-ecs/core @forge-ecs/movement @forge-ecs/spatial @forge-ecs/crowd
```

## Пример

```ts
import { createWorld } from '@forge-ecs/core';
import { Position } from '@forge-ecs/movement';
import { CrowdBody, createCrowdResolver, registerCrowdTypes } from '@forge-ecs/crowd';

const ecs = createWorld();

ecs.types.component(Position);
registerCrowdTypes(ecs);
ecs.initialize();
const actor = ecs.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(CrowdBody, { radius: 0.2, personalClearance: 0.08, priority: 1 });
const crowd = createCrowdResolver(ecs, {
    cellSize: 1,
    maxBodyRadius: 0.5,
    maxPersonalClearance: 0.3,
});

crowd.sync([actor]);
const result = crowd.resolve(actor, {
    desiredMovement: { x: 0.05, y: 0 },
    maxLateralAdjustment: 0.02,
});
const position = actor.ref(Position);

position.x += result.movement.x;
position.y += result.movement.y;
crowd.update(actor);
crowd.dispose();
ecs.dispose();
```

## Как это работает

CrowdBody хранит радиус, личный зазор и приоритет. resolve вычисляет разрешённое перемещение и причину ограничения, но не меняет Position. Приложение применяет результат, затем вызывает update до обработки следующего участника. Для последовательного порядка доступен orderByCrowdPriority.

## Границы ответственности

Есть ограничения коридора, проверка всего отрезка движения и allocator стабильных мест. Пакет не строит маршруты и не разрешает переход дороги. Он не гарантирует выход из любой пробки. Индекс и места принадлежат конкретному миру и восстанавливаются приложением после загрузки; dispose вызывается явно. Требуется spatial версии 0.2.0 или новее в совместимой ветке.

[Исходник примера](https://github.com/VitProg/forge-ecs/blob/main/packages/crowd/examples/crowd-separation.ts).

[Исходник примера восстановления движения](https://github.com/VitProg/forge-ecs/blob/main/packages/crowd/examples/crowd-stuck-recovery.ts). Запустите его командой `pnpm --filter @forge-ecs/crowd example:stuck`. Порог, заданный вызывающей стороной, только сообщает о длительном отсутствии прогресса. Восстановление остаётся ответственностью приложения: в примере оно удаляет препятствие и повторяет движение. Библиотека не телепортирует сущность и не выбирает автоматическое действие восстановления.

## Сохранение и загрузка

CrowdBody сохраняется вместе с миром. Пространственный индекс и распределённые места ожидания остаются производными runtime-данными: после загрузки приложение заново собирает индекс и восстанавливает места по своей логике очередей.
