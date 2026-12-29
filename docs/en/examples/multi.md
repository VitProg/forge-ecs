# Repeated component records

[← Back to examples](../examples.md)

## Purpose

Registers a `multiComponent`, adds several records, and exercises ordered and unordered removal.

## How it works

1. Register `Inventory` as a `multiComponent` and attach it to a bag entity.
2. Add three records and remove one without preserving order.
3. Check the compacted values, reject an out-of-range index, and clear the remaining records.

## Expected result

The checks verify active length and retained values, and confirm that invalid indices are rejected without changing the collection unexpectedly.

## Run this example

`pnpm build`

`node dist/examples/multi.js`

## Source

[https://github.com/VitProg/forge-ecs/blob/main/examples/multi.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/multi.ts)

<details>
<summary>Full source</summary>

Complete source code follows.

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
