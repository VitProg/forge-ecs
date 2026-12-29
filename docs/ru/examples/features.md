# Bootstrap features

[← К оглавлению примеров](../examples.md)

## Назначение

Определяет реализацию `FeatureBase`, которая регистрирует компонент и одноразовую систему во время bootstrap.

## Как работает пример

1. Реализовать `FeatureBase`, регистрирующую компонент в `registerTypes`.
2. Зарегистрировать call-once систему, которая создаёт сущность с этим компонентом.
3. Добавить feature в мир и проверить порядок bootstrap и создание ровно одной сущности.

## Ожидаемый результат

Проверки подтверждают завершение общих этапов регистрации и создание ожидаемой сущности ровно один раз.

## Запуск примера

`pnpm build`

`node dist/examples/features.js`

## Исходник

[https://github.com/VitProg/forge-ecs/blob/main/examples/features.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/features.ts)

<details>
<summary>Полный код</summary>

Полный исходный код приведён ниже.

```typescript
import { FeatureBase, component, createWorld } from '../src/index.js';
import type { World } from '../src/index.js';

const Started = component(() => {
    return { value: false };
});

class StartupFeature extends FeatureBase {
    override registerTypes(world: World): void {
        world.types.component(Started);
    }

    override registerSystems(world: World): void {
        world.systems.addCallOnce((current) => {
            current.newEntity()
                .set(Started, { value: true });
        });
    }
}
const ecs = createWorld();

ecs.features.add(new StartupFeature());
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

</details>
