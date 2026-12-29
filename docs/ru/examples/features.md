# Bootstrap features

[← К оглавлению примеров](../examples.md)

## Назначение

Определяет feature descriptor, который регистрирует компонент и одноразовую систему во время bootstrap.

## Как работает пример

1. Создать descriptor через `createFeature` и зарегистрировать компонент в `registerTypes`.
2. Зарегистрировать call-once систему, которая создаёт сущность с этим компонентом.
3. Добавить feature в мир и проверить порядок bootstrap и создание ровно одной сущности.

## Ожидаемый результат

Проверки подтверждают завершение общих этапов регистрации и создание ожидаемой сущности ровно один раз.

## Запуск примера

`pnpm dlx @forge-ecs/examples features`

## Исходник

[https://github.com/VitProg/forge-ecs/blob/main/examples/features.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/features.ts)

::: details Полный код

```typescript
import { createFeature, component, createWorld } from '@forge-ecs/core';

const Started = component(() => {
    return { value: false };
});
const StartupFeature = createFeature({
    registerTypes(ecs) {
        ecs.types.component(Started);
    },
    registerSystems(ecs) {
        ecs.systems.addCallOnce((current) => {
            current.newEntity()
                .set(Started, { value: true });
        });
    },
});
const ecs = createWorld();

ecs.features.add(StartupFeature);
ecs.initialize();

if (
    ecs.query()
        .count() !== 1 ||
    !ecs.query()
        .first()
        ?.read(Started).value
) {
    throw new Error('Feature bootstrap did not register types before one-shot systems');
}

ecs.dispose();
console.log('features: shared bootstrap registration and call-once system');
```

:::
