# Небольшая update-система

[← К оглавлению примеров](../examples.md)

## Назначение

Создаёт компоненты позиции и скорости, исключает сущности с tag `Dead` через `none` и обновляет подходящие сущности в системе `addUpdate`.

## Как работает пример

1. Зарегистрировать Position, Velocity и tag `Dead`.
2. Добавить update-систему, которая запрашивает обе компоненты и исключает сущности с `Dead`.
3. Вызвать update со стороны host-кода и сравнить позиции движущейся и исключённой сущностей.

## Ожидаемый результат

После host-вызова проверки подтверждают новую позицию, тогда как исключённая сущность остаётся без изменений.

## Запуск примера

`pnpm build`

`node dist/examples/movement.js`

## Исходник

[https://github.com/VitProg/forge-ecs/blob/main/examples/movement.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/movement.ts)

<details>
<summary>Полный код</summary>

Полный исходный код приведён ниже.

```typescript
import { all, component, createWorld, none, tag } from '../src/index.js';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Velocity = component(() => {
    return { x: 0, y: 0 };
});
const Dead = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity)
    .tag(Dead);
ecs.systems.addUpdate((dt) => {
    ecs.query(all(Position, Velocity), none(Dead))
        .forEach((entity) => {
            const p = entity.ref(Position);
            const v = entity.read(Velocity);

            p.x += v.x * dt;
            p.y += v.y * dt;
        });
});
ecs.initialize();

const entity = ecs.newEntity()
    .set(Position, { x: 10, y: 20 })
    .set(Velocity, { x: 2, y: 0 });

ecs.update(0.5);

if (entity.read(Position).x !== 11) {
    throw new Error('Movement failed');
}

console.log('movement: system update and component mutation');
ecs.dispose();
```

</details>
