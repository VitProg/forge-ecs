# Очистка при удалении и перезагрузке мира

[← К оглавлению примеров](../examples.md)

## Назначение

Сочетает lifecycle-hooks, `multiComponent`, relations и повторную загрузку snapshot.

## Как работает пример

1. Зарегистрировать компонент с onAdd/onDelete, а также Multi-записи и relations.
2. Создать связанные сущности и выполнить lifecycle-изменения через query.
3. Сохранить и перезагрузить мир, сравнить активные handles и проверить, что финальная очистка освободила все.

## Ожидаемый результат

Счётчики и проверки подтверждают вызов нужной очистки при удалении сущностей и замене содержимого мира, а также согласованное состояние загруженных сущностей и связей.

## Запуск примера

`pnpm build`

`node dist/examples/destruction.js`

## Исходник

[https://github.com/VitProg/forge-ecs/blob/main/examples/destruction.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/destruction.ts)

<details>
<summary>Полный код</summary>

Полный исходный код приведён ниже.

```typescript
import { all, component, createWorld, multiComponent, relation } from '../src/index.js';

let nativeHandles = 0;
const Body = component(
    () => {
        return { area: 10 };
    },
    {
        stableId: 'body-v1',
        onAdd: () => {
            return nativeHandles++;
        },
        onDelete: () => {
            return nativeHandles--;
        },
    },
);
const hit = multiComponent(
    () => {
        return { radius: 0 };
    },
    { stableId: 'hit-v1' },
);
const fragments = relation({ many: true, stableId: 'fragments-v1' });
const ecs = createWorld();

ecs.types.component(Body)
    .multi(hit)
    .relation(fragments);
ecs.initialize();

const asteroid = ecs.newEntity()
    .set(Body, { area: 10 });

asteroid.multi(hit)
    .add({ radius: 1 });
// This mock split exercises ECS lifetimes; geometry and physics belong to a host adapter.
ecs.query(all(Body, hit))
    .forEach((entity) => {
        const fragment = ecs.newEntity()
            .set(Body, { area: entity.read(Body).area / 2 });

        entity.link(fragments, fragment);
        entity.multi(hit)
            .clear();
    });

const json = ecs.save();

for (let i = 0; i < 5; i++) {
    ecs.load(json);
}

if (nativeHandles !== 2 || ecs.entityCount !== 2) {
    throw new Error('Snapshot ownership failed');
}

ecs.dispose();

if (Number(nativeHandles) !== 0) {
    throw new Error('Native handle leak');
}

console.log(
    'destruction: repeated hits, split mock, links, snapshots and ownership cleanup',
);
```

</details>
