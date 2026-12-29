# Миры, сущности и идентичность

[← К оглавлению примеров](../examples.md)

## Назначение

Знакомит с `createWorld`, `component`, созданием сущностей, `EntityGID`, `resolve`, уничтожением и повторным использованием слотов.

## Как работает пример

1. Создать мир, зарегистрировать `Position` и инициализировать реестр типов.
2. Создать сущность, сохранить её GID и проверить, что `resolve` возвращает активный handle.
3. Удалить её, создать замену, сравнить slot и generation, затем повторно разрешить старый GID.

## Ожидаемый результат

Проверки подтверждают, что сохранённый GID находит живую сущность, замена может занять освободившийся слот с новой идентичностью, а устаревшая ссылка больше не считается живой.

## Запуск примера

`pnpm build`

`node dist/examples/basics.js`

## Исходник

[https://github.com/VitProg/forge-ecs/blob/main/examples/basics.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/basics.ts)

<details>
<summary>Полный код</summary>

Полный исходный код приведён ниже.

```typescript
import { component, createWorld } from '../src/index.js';

const Position = component(() => {
    return { x: 0 };
});
const ecs = createWorld();

ecs.types.component(Position);
ecs.initialize();

const first = ecs.newEntity()
    .set(Position, { x: 4 });
const savedGid = first.gid;

if (ecs.resolve(savedGid) !== first || !first.isAlive) {
    throw new Error('Entity GID did not resolve in its world');
}

first.destroy();
const replacement = ecs.newEntity()
    .set(Position, { x: 8 });

if (replacement.id !== first.id || replacement.generation === first.generation) {
    throw new Error('Reused entity slot did not advance generation');
}

if (ecs.resolve(savedGid) !== undefined || first.isAlive) {
    throw new Error('A stale GID or entity became live again');
}

ecs.dispose();
console.log('basics: typed registration, GID resolution, generation reuse');
```

</details>
