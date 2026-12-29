# Фильтры и обход запросов

[← К оглавлению примеров](../examples.md)

## Назначение

Сочетает `all`, `any`, `none`, `not`, `or` и `where` с терминальными операциями, callback-обходами и итераторами.

## Как работает пример

1. Создать сущности с разными сочетаниями `Position`, `Velocity` и `Dead`.
2. Составить `all`, `any`, `none`, `not`, `or` и `where`, затем проверить совпадения и результаты terminal-методов.
3. Прочитать результаты callback-ами и итераторами, затем попробовать структурную мутацию внутри `forEachStable`.

## Ожидаемый результат

Проверки показывают, какие сущности проходят фильтры, и демонстрируют, что stable-обход запрещает структурные изменения, сохраняя разрешённые чтения и изменение полей.

## Запуск примера

`pnpm build`

`node dist/examples/queries.js`

## Исходник

[https://github.com/VitProg/forge-ecs/blob/main/examples/queries.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/queries.ts)

<details>
<summary>Полный код</summary>

Полный исходный код приведён ниже.

```typescript
import { all, any, component, createWorld, none, not, or, tag } from '../src/index.js';

const Position = component(() => {
    return { x: 0 };
});
const Velocity = component(() => {
    return { x: 0 };
});
const Dead = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity)
    .tag(Dead);
ecs.initialize();
const moving = ecs.newEntity()
    .set(Position, { x: 2 })
    .set(Velocity, { x: 1 });

ecs.newEntity()
    .set(Position, { x: 5 })
    .setTag(Dead);
ecs.newEntity()
    .set(Velocity, { x: 3 });

const activeMoving = ecs.query(all(Position, Velocity), none(Dead), any(Velocity));

if (
    activeMoving.count() !== 1 ||
    activeMoving.one() !== moving ||
    !activeMoving.contains(moving)
) {
    throw new Error('Presence filters or query terminals failed');
}

let total = 0;

activeMoving.forEachEntityComponents((entity, position, velocity) => {
    total += position.x + velocity.x;

    if (entity !== moving) {
        throw new Error('Entity/component callback mismatch');
    }
});
let stableValue = 0;

activeMoving.forEachStableEntityComponents((entity, position, velocity) => {
    if (entity !== moving) {
        throw new Error('Stable entity/component callback mismatch');
    }

    position.x += velocity.x;
    stableValue = position.x;
});
const componentTuples = [...activeMoving.iterateComponents()];
let directValue = 0;

activeMoving.forEachComponents((position, velocity) => {
    directValue = position.x + velocity.x;
});
const expression = ecs.query(or(all(Position), all(Velocity)), not(all(Dead)))
    .where((entity) => {
        return entity.id !== moving.id;
    });

if (
    total !== 3 ||
    stableValue !== 3 ||
    directValue !== 4 ||
    componentTuples.length !== 1 ||
    expression.count() !== 1 ||
    [...activeMoving].length !== 1 ||
    !activeMoving.any() ||
    activeMoving.first() !== moving
) {
    throw new Error('Logical filters, callbacks, terminals, or iterators failed');
}

let structuralGuardWorked = false;

try {
    activeMoving.forEachStable((entity) => {
        return entity.destroy();
    });
} catch {
    structuralGuardWorked = moving.isAlive;
}

if (!structuralGuardWorked) {
    throw new Error('Stable iteration allowed structural mutation');
}

ecs.dispose();
console.log('queries: filters, where, terminals, callbacks, iterator, stable guard');
```

</details>
