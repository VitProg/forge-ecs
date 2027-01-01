# Движение

[История изменений](changelog/movement.md)

Общие компоненты и системы для перемещения объектов в двумерной плоскости. Подходит для частиц, персонажей и других сущностей, которым нужно двигаться по скорости, независимо от графического движка.

## Установка

```sh
pnpm add @forge-ecs/core @forge-ecs/movement
```

## Пример

```ts
import { createWorld } from '@forge-ecs/core';
import {
    createMovementFeature,
    FreeMovementTag,
    Position,
    PreviousPosition,
    Rotation,
    Velocity,
} from '@forge-ecs/movement';

const ecs = createWorld();

ecs.addFeature(createMovementFeature());
ecs.initialize();
const actor = ecs.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(PreviousPosition, { x: 0, y: 0 })
    .set(Rotation, { angle: 0 })
    .set(Velocity, { x: 3, y: 0 })
    .setTag(FreeMovementTag);

ecs.update(0.5);
console.log(actor.read(Position).x);
ecs.dispose();
```

## Как это работает

Position и Velocity содержат x/y, Rotation — угол в радианах. Числа хранятся в F32-колонках. FreeMovementTag явно включает свободное движение; сущность без этого тега система не перемещает. В примере за полсекунды координата x становится 1.5.

## Границы ответственности

Сначала сохраняется предыдущая поза, затем применяется скорость и обновляется ориентация. Отдельно доступны createPoseHistorySystem, createFreeMovementSystem и createVelocityOrientationSystem. Частоту вызова ecs.update определяет приложение. Поиск пути, препятствия и визуальная интерполяция относятся к отдельным системам.

[Исходник примера](https://github.com/VitProg/forge-ecs/blob/main/packages/movement/examples/free-movement.ts).

## Сохранение и загрузка

Общие компоненты позы и скорости и FreeMovementTag имеют постоянные идентификаторы формата и включаются в ecs.save(). После ecs.load() получите сущности заново: ссылки, созданные до загрузки, больше не действуют.
