# Expected safety errors

[← Back to examples](../examples.md)

## Purpose

Exercises invalid component access, query nesting, and structural mutation guards.

## How it works

1. Create an entity missing a component and attempt an invalid data access.
2. Exercise the event receiver and query nesting cases that must be rejected.
3. Try structural mutation inside stable iteration and catch each expected guard error.

## Expected result

Each negative case is wrapped in an explicit assertion so the program succeeds only when the expected operation is rejected with the library's documented safety behavior.

## Run this example

`pnpm build`

`node dist/examples/contracts.js`

## Source

[https://github.com/VitProg/forge-ecs/blob/main/examples/contracts.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/contracts.ts)

<details>
<summary>Full source</summary>

Complete source code follows.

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
