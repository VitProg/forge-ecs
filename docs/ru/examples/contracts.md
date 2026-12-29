# Ожидаемые ошибки безопасности

[← К оглавлению примеров](../examples.md)

## Назначение

Проверяет некорректный доступ к компоненту, вложенные запросы и запреты на структурные изменения.

## Как работает пример

1. Создать сущность без компонента и попробовать получить его данные недопустимым способом.
2. Проверить случаи вложения receiver и query, которые должны отклоняться.
3. Попробовать структурную мутацию при stable-обходе и перехватить ожидаемые ошибки guard.

## Ожидаемый результат

Каждый отрицательный сценарий содержит явную проверку, поэтому программа проходит только тогда, когда библиотека отклоняет операцию согласно документированному контракту безопасности.

## Запуск примера

`pnpm build`

`node dist/examples/contracts.js`

## Исходник

[https://github.com/VitProg/forge-ecs/blob/main/examples/contracts.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/contracts.ts)

<details>
<summary>Полный код</summary>

Полный исходный код приведён ниже.

```typescript
import { all, component, createWorld, event } from '../src/index.js';

const Position = component(() => {
    return { x: 0 };
});
const Ping = event<{ value: number }>();
const ecs = createWorld();

ecs.types.component(Position);
ecs.initialize();
const entity = ecs.newEntity()
    .ensure(Position);
let absentRejected = false;

try {
    entity.ref(
        component(() => {
            return { x: 1 };
        }),
    );
} catch {
    absentRejected = true;
}

let nestedReceiverRejected = false;
const receiver = ecs.registerEventReceiver(Ping);

ecs.sendEvent(Ping, { value: 1 });
receiver.forEach(() => {
    try {
        receiver.forEach(() => {
            return undefined;
        });
    } catch {
        nestedReceiverRejected = true;
    }
});
let stableMutationRejected = false;

try {
    ecs.query(all(Position))
        .forEachStable(() => {
            ecs.newEntity();
        });
} catch {
    stableMutationRejected = true;
}

if (
    !absentRejected ||
    !nestedReceiverRejected ||
    !stableMutationRejected ||
    !entity.isAlive
) {
    throw new Error('Expected safety boundaries were not enforced');
}

receiver.dispose();
ecs.dispose();
console.log('contracts: missing component, nested receiver and stable mutation errors');
```

</details>
