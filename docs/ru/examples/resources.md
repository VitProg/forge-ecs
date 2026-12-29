# Owned и borrowed ресурсы

[← К оглавлению примеров](../examples.md)

## Назначение

Регистрирует ресурсы с lifecycle-callback и показывает собственные значения, borrowed aliases, замену, удаление и reset мира.

## Как работает пример

1. Определить owned и borrowed ресурсы с разными lifecycle-callback.
2. Зарегистрировать оба ресурса и изменить borrowed-объект host через мир.
3. Удалить owned-значение, сбросить мир и сравнить callback-и, подтверждая, что borrowed alias остаётся во владении host.

## Ожидаемый результат

Счётчики подтверждают, что ForgeECS освобождает принадлежащие ему значения, а заимствованный host-сервис остаётся под управлением host-кода.

## Запуск примера

`pnpm build`

`node dist/examples/resources.js`

## Исходник

[https://github.com/VitProg/forge-ecs/blob/main/examples/resources.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/resources.ts)

<details>
<summary>Полный код</summary>

Полный исходный код приведён ниже.

```typescript
import { createWorld, resource } from '../src/index.js';

let opened = 0;
let closed = 0;
const owned = resource<{ label: string }>({
    onAdd: () => {
        opened++;
    },
    onDelete: () => {
        closed++;
    },
});
let borrowedReleased = 0;
const borrowed = resource<{ count: number }>({
    onDelete: () => {
        borrowedReleased++;
    },
});
const hostService = { count: 3 };
const ecs = createWorld();

ecs.setResource(owned, { label: 'audio' });
ecs.setResource(borrowed, hostService, false);
ecs.initialize();
ecs.getResource(borrowed).count++;

if (ecs.tryGetResource(borrowed) !== hostService || hostService.count !== 4) {
    throw new Error('Borrowed resource alias was copied');
}

if (!ecs.deleteResource(owned) || closed !== 1 || ecs.deleteResource(owned)) {
    throw new Error('Owned resource cleanup contract failed');
}

ecs.reset();

if (ecs.getResource(borrowed) !== hostService) {
    throw new Error('Reset removed a resource');
}

ecs.dispose();

if (opened !== 1 || closed !== 1 || borrowedReleased !== 0) {
    throw new Error('Owned and borrowed resource lifecycles were not distinguished');
}

console.log('resources: owned lifecycle, borrowed alias and reset semantics');
```

</details>
