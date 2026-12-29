# Числовое хранилище и прямые колонки

[← К оглавлению примеров](../examples.md)

## Назначение

Использует `numericComponent`, `F32` и `I32`, затем читает значения через `ref` и callback `forEachColumns` у запроса.

## Как работает пример

1. Зарегистрировать `Position` с полями `F32` и `Stats` с полем `I32`.
2. Создать подходящие сущности и изменить числовое поле через `ref`.
3. Прочитать ID и TypedArray через `forEachColumns`, затем проверить атомарный отказ некорректной целочисленной записи.

## Ожидаемый результат

Проверяются значения колонок и ID сущностей, а выходящая за диапазон числовая запись должна быть отклонена, а не незаметно испортить хранимые данные.

## Запуск примера

`pnpm build`

`node dist/examples/numeric-columns.js`

## Исходник

[https://github.com/VitProg/forge-ecs/blob/main/examples/numeric-columns.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/numeric-columns.ts)

<details>
<summary>Полный код</summary>

Полный исходный код приведён ниже.

```typescript
import { all, createWorld, F32, I32, numericComponent } from '../src/index.js';

const Position = numericComponent({ x: F32, y: F32 });
const Stats = numericComponent({ score: I32 });
const ecs = createWorld();

ecs.types.component(Position)
    .component(Stats);
ecs.initialize();
const a = ecs.newEntity()
    .set(Position, { x: 1, y: 2 })
    .set(Stats, { score: 4 });
const b = ecs.newEntity()
    .set(Position, { x: 3, y: 4 })
    .set(Stats, { score: 5 });

a.ref(Position).x += 2;
let idsSeen = 0;

ecs.query(all(Position, Stats))
    .forEachColumns((ids, positions, stats) => {
        for (const id of ids) {
            positions.x[id] += stats.score[id];
            idsSeen++;
        }
    });

if (idsSeen !== 2 || a.read(Position).x !== 7 || b.read(Position).x !== 8) {
    throw new Error('TypedArray column pass failed');
}

let invalidRejected = false;

try {
    a.set(Stats, { score: 1.5 });
} catch {
    invalidRejected = a.read(Stats).score === 4;
}

if (!invalidRejected) {
    throw new Error('Invalid integer column write was not atomic');
}

ecs.dispose();
console.log('numeric-columns: checked records and direct typed columns');
```

</details>
