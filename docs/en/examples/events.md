# Independent event receivers

[← Back to examples](../examples.md)

## Purpose

Sends typed events to multiple receivers registered at different times.

## How it works

1. Register two receivers for the typed `Damage` event.
2. Send the first event and consume it through the first receiver.
3. Register a late receiver, send another event, and compare each receiver’s total.

## Expected result

The expected totals confirm that receivers keep independent cursors and that a late receiver observes events sent after its registration.

## Run this example

`pnpm build`

`node dist/examples/events.js`

## Source

[https://github.com/VitProg/forge-ecs/blob/main/examples/events.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/events.ts)

<details>
<summary>Full source</summary>

Complete source code follows.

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
