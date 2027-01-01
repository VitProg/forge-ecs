# Следование маршруту

[История изменений](changelog/path-following.md)

Двигает сущность по заранее подготовленному пути из прямых участков и круговых дуг. Подходит для транспорта, движения по рельсам и любых объектов, которым важно точно проходить повороты.

## Установка

```sh
pnpm add @forge-ecs/core @forge-ecs/movement @forge-ecs/path-following
```

## Пример

```ts
import { createWorld } from '@forge-ecs/core';
import { createMovementFeature, Position, Rotation } from '@forge-ecs/movement';
import {
    createPathFollowingFeature,
    followPath,
    preparePath,
} from '@forge-ecs/path-following';

const ecs = createWorld();

ecs.addFeature(createMovementFeature());
ecs.addFeature(createPathFollowingFeature());
ecs.initialize();
const path = preparePath([
    { kind: 'line', start: { x: 0, y: 0 }, end: { x: 1, y: 0 } },
    {
        kind: 'arc',
        center: { x: 1, y: 1 },
        radius: 1,
        startAngle: -Math.PI / 2,
        sweepAngle: Math.PI / 2,
    },
]);
const actor = ecs.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(Rotation, { angle: 0 });

followPath(actor, path, { speed: 1, maxDistancePerUpdate: 0.1 });
ecs.update(1 / 30);
ecs.dispose();
```

## Как это работает

preparePath проверяет стыки, вычисляет длины и создаёт неизменяемое описание. Исполнитель продвигается по расстоянию и получает положение и направление из одной траектории. maxDistancePerUpdate ограничивает разрешённый шаг, даже если скорость позволяет пройти дальше.

## Границы ответственности

pausePathFollowing и resumePathFollowing сохраняют прогресс; followPath назначает новый путь и сбрасывает продвижение. PathArrivalEvent отправляется один раз на назначенный маршрут. Пакет не ищет путь и не знает о ПДД. followPath снимает FreeMovementTag; для собственного pipeline guard-система должна запускаться до обоих исполнителей движения.

[Исходник примера](https://github.com/VitProg/forge-ecs/blob/main/packages/path-following/examples/path-following.ts).

## Сохранение и загрузка

PathFollowing сохраняет логические секции маршрута, пройденное расстояние, скорость, лимит шага и паузу. При загрузке путь проверяется и подготавливается заново; движение можно продолжить посреди дуги. Для уже завершённого пути событие прибытия не генерируется заново. Некорректный маршрут отклоняется до сброса текущего мира.
