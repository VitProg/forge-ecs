# Повторяемые записи компонентов

[← К оглавлению примеров](../examples.md)

## Назначение

Регистрирует `multiComponent`, добавляет несколько записей и показывает упорядоченное и неупорядоченное удаление.

## Как работает пример

1. Зарегистрировать `Inventory` как `multiComponent` и подключить его к entity bag.
2. Добавить три записи и удалить одну без сохранения порядка.
3. Проверить уплотнённые значения, отклонить индекс за границами и очистить оставшиеся записи.

## Ожидаемый результат

Проверки подтверждают активную длину и сохранённые значения, а некорректный индекс должен быть отклонён без неожиданного изменения коллекции.

## Запуск примера

`pnpm build`

`node dist/examples/multi.js`

## Исходник

[https://github.com/VitProg/forge-ecs/blob/main/examples/multi.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/multi.ts)

<details>
<summary>Полный код</summary>

Полный исходный код приведён ниже.

```typescript
import { createWorld, multiComponent } from '../src/index.js';

const Inventory = multiComponent(() => {
    return { item: '', count: 0 };
});
const ecs = createWorld();

ecs.types.multi(Inventory);
ecs.initialize();
const bag = ecs.newEntity()
    .multi(Inventory);

bag.add({ item: 'ore', count: 2 });
bag.add({ item: 'fuel', count: 1 });
bag.add({ item: 'map', count: 1 });
bag.remove(1, false);

if (bag.length !== 2 || bag.get(1).item !== 'map') {
    throw new Error('Unordered removal failed');
}

let boundsRejected = false;

try {
    bag.get(2);
} catch (error) {
    boundsRejected = error instanceof RangeError;
}

if (!boundsRejected || bag.values().length !== 2) {
    throw new Error('Multi bounds or values failed');
}

bag.clear();

if (Number(bag.length) !== 0) {
    throw new Error('Multi clear failed');
}

ecs.dispose();
console.log('multi: repeated records, unordered remove, bounds and clear');
```

</details>
