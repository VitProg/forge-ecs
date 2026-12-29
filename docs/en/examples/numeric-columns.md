# Numeric storage and direct columns

[← Back to examples](../examples.md)

## Purpose

Uses `numericComponent`, `F32`, and `I32`, then reads numeric values through `ref` and a query's `forEachColumns` callback.

## How it works

1. Register `Position` with `F32` fields and `Stats` with an `I32` field.
2. Create matching entities and update a numeric field through `ref`.
3. Read IDs and TypedArrays in `forEachColumns`, then confirm an invalid integer write is rejected atomically.

## Expected result

It checks column values and entity IDs and confirms that an out-of-range numeric write is rejected rather than silently corrupting the stored data.

## Run this example

`pnpm build`

`node dist/examples/numeric-columns.js`

## Source

[https://github.com/VitProg/forge-ecs/blob/main/examples/numeric-columns.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/numeric-columns.ts)

<details>
<summary>Full source</summary>

Complete source code follows.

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
