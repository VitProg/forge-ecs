# Lifecycle, stages, and scheduling

[← Back to examples](../examples.md)

## Purpose

Uses system factories and the system manager to demonstrate initialization, host-driven stages, ordering, and rate-limited work.

## How it works

1. Register callbacks for update, fixed, late, and render stages and record their order.
2. Create a system with lifecycle hooks and rate-limited work.
3. Run host-controlled stages with selected elapsed times and check order, count, and final component state.

## Expected result

Assertions record the order of callbacks and the number of updates, making lifecycle and scheduling behavior visible without a host engine.

## Run this example

`pnpm build`

`node dist/examples/systems.js`

## Source

[https://github.com/VitProg/forge-ecs/blob/main/examples/systems.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/systems.ts)

<details>
<summary>Full source</summary>

Complete source code follows.

```typescript
import { all, component, createSystem, createWorld } from '../src/index.js';

const Counter = component(() => {
    return { value: 0 };
});
const ecs = createWorld();

ecs.types.component(Counter);
const order: string[] = [];
const entity = ecs.newEntity()
    .ensure(Counter);

ecs.systems.addFixed(() => {
    order.push('fixed');
});
ecs.systems.addLate(() => {
    order.push('late');
});
ecs.systems.addRender(() => {
    order.push('render');
});
ecs.systems.addUpdate(
    createSystem({
        init() {
            order.push('init');
        },
        update(dt, world) {
            world.query(all(Counter))
                .forEachStableComponents((counter) => {
                    counter.value += dt;
                });
            order.push('update');
        },
        destroy() {
            order.push('destroy');
        },
    }),
);
let elapsed = 0;

ecs.systems.addRateLimitedUpdate(2, (dt) => {
    elapsed += dt;
});
ecs.initialize();
ecs.fixed(0.1);
ecs.late(0.01);
ecs.update(0.25);
ecs.update(0.25);
ecs.render(0.01);
const finalValue = entity.read(Counter).value;

ecs.dispose();

if (
    finalValue !== 0.5 ||
    elapsed !== 0.5 ||
    order.join(',') !== 'init,fixed,late,update,update,render,destroy'
) {
    throw new Error('System stages, rate limiter, or lifecycle order failed');
}

console.log('systems: lifecycle, stages, ordering and rate-limited elapsed time');
```

</details>
