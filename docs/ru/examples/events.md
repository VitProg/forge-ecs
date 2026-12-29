# Независимые получатели событий

[← К оглавлению примеров](../examples.md)

## Назначение

Отправляет типизированные события нескольким получателям, зарегистрированным в разное время.

## Как работает пример

1. Зарегистрировать два receiver типизированного события `Damage`.
2. Отправить первое событие и прочитать его первым receiver.
3. Зарегистрировать поздний receiver, отправить следующее событие и сравнить суммы получателей.

## Ожидаемый результат

Ожидаемые суммы подтверждают, что у каждого получателя свой cursor, а поздняя подписка получает события, отправленные после регистрации.

## Запуск примера

`pnpm build`

`node dist/examples/events.js`

## Исходник

[https://github.com/VitProg/forge-ecs/blob/main/examples/events.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/events.ts)

<details>
<summary>Полный код</summary>

Полный исходный код приведён ниже.

```typescript
import { createWorld, event } from '../src/index.js';

const Damage = event<{ amount: number }>();
const ecs = createWorld();
const first = ecs.registerEventReceiver(Damage);
const second = ecs.registerEventReceiver(Damage);

ecs.sendEvent(Damage, { amount: 4 });
let firstTotal = 0;

first.forEach(({ value }) => {
    firstTotal += value.amount;
});
const late = ecs.registerEventReceiver(Damage);

ecs.sendEvent(Damage, { amount: 3 });
let secondTotal = 0;
let lateTotal = 0;

second.forEach(({ value }) => {
    secondTotal += value.amount;
});
late.forEach(({ value }) => {
    lateTotal += value.amount;
});

if (firstTotal !== 4 || secondTotal !== 7 || lateTotal !== 3) {
    throw new Error('Receiver cursors or late subscription failed');
}

first.dispose();
second.dispose();
late.dispose();
ecs.dispose();
console.log('events: independent cursors and late receiver starts at current tail');
```

</details>
