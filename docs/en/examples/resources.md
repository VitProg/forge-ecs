# Owned and borrowed resources

[← Back to examples](../examples.md)

## Purpose

Registers resources with lifecycle callbacks and demonstrates owned values, borrowed aliases, replacement, deletion, and world reset.

## How it works

1. Define owned and borrowed resources with separate lifecycle callbacks.
2. Register both resources and mutate the borrowed host object through the world.
3. Delete the owned value, reset the world, and compare callbacks to verify the borrowed alias remains host-owned.

## Expected result

Counters assert that ForgeECS invokes cleanup for values it owns while a borrowed host service remains under host ownership.

## Run this example

`pnpm build`

`node dist/examples/resources.js`

## Source

[https://github.com/VitProg/forge-ecs/blob/main/examples/resources.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/resources.ts)

<details>
<summary>Full source</summary>

Complete source code follows.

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
