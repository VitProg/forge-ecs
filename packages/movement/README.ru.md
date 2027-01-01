# @forge-ecs/movement

[История изменений](CHANGELOG.ru.md)

Числовые компоненты и независимые системы двумерного движения для ForgeECS. Координаты задаются в плоскости XY, угол `Rotation.angle` измеряется в радианах.

```ts
import { createWorld } from '@forge-ecs/core';
import {
    createMovementFeature,
    FreeMovementTag,
    Position,
    Velocity,
} from '@forge-ecs/movement';

const world = createWorld();

world.features.add(createMovementFeature());
world.initialize();
world.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(Velocity, { x: 3, y: 1 })
    .setTag(FreeMovementTag);
world.update(1 / 60);
```

Свободный шаг и ориентация применяются только к сущностям с `FreeMovementTag`. Исполнитель маршрута не должен ставить этот тег, пока сам изменяет позицию. `createPoseHistorySystem`, `createFreeMovementSystem` и `createVelocityOrientationSystem` можно подключать отдельно. Сначала сохраняется предыдущая поза, затем меняется позиция, после этого вычисляется ориентация.

Feature регистрирует `Position`, `PreviousPosition`, `Rotation`, `PreviousRotation`, `Velocity` и `FreeMovementTag`. Числовые поля хранятся в F32. Системы не хранят изменяемое глобальное состояние. Неположительный или неконечный dt не меняет текущую позу. При нулевой скорости текущий угол сохраняется.

У всех шести дескрипторов есть версионированные stable ID, поэтому `World.save()` включает их в snapshot. `World.load()` восстанавливает числовые значения F32 и ownership свободного движения.

Исполняемый headless-пример с двумя независимыми мирами находится в `examples/free-movement.ts`.
