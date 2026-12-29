# Объектные и числовые компоненты, tags

[← К оглавлению примеров](../examples.md)

## Назначение

Показывает обычные объектные компоненты, числовой компонент, `tag`, `setTag`, `hasAll`, `read` и `ref`.

## Как работает пример

1. Зарегистрировать объектный `Profile`, числовой `Position` и tag наличия `Selected`.
2. Установить все три на сущность и изменить профиль через `ref`.
3. Проверить `hasAll` и `read`, затем убедиться, что у другой сущности `tryGet` и `hasAny` сообщают об отсутствии.

## Ожидаемый результат

Проверяется изменение данных через ссылку, наличие tag без payload и поведение необязательного поиска компонента.

## Запуск примера

`pnpm build`

`node dist/examples/components-tags.js`

## Исходник

[https://github.com/VitProg/forge-ecs/blob/main/examples/components-tags.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/components-tags.ts)

<details>
<summary>Полный код</summary>

Полный исходный код приведён ниже.

```typescript
import { all, component, createWorld, F32, numericComponent, tag } from '../src/index.js';

const Profile = component(() => {
    return { label: 'new', score: 0 };
});
const Position = numericComponent({ x: F32, y: F32 });
const Selected = tag();
const ecs = createWorld();

ecs.types.component(Profile)
    .component(Position)
    .tag(Selected);
ecs.initialize();

const entity = ecs.newEntity()
    .set(Profile, { label: 'pilot', score: 7 })
    .set(Position, { x: 3, y: 5 })
    .setTag(Selected);

entity.ref(Profile).score++;

if (!entity.hasAll(Profile, Position, Selected) || entity.read(Profile).score !== 8) {
    throw new Error('Object component or tag contract failed');
}

const absent = ecs.newEntity();

if (absent.tryGet(Profile) !== undefined || absent.hasAny(Selected, Profile)) {
    throw new Error('Absent component lookup failed');
}

ecs.dispose();
console.log('components-tags: object and numeric data, presence-only tag');
```

</details>
