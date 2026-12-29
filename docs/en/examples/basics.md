# Worlds, entities, and identity

[← Back to examples](../examples.md)

## Purpose

Introduces `createWorld`, `component`, entity creation, `EntityGID`, `resolve`, destruction, and slot reuse.

## How it works

1. Create a world, register `Position`, and initialize the type registry.
2. Create an entity, save its GID, and confirm `resolve` returns the live handle.
3. Destroy it and create a replacement, then compare slot and generation and resolve the old GID.

## Expected result

Assertions confirm that a saved GID resolves to its live entity, a replacement can reuse a slot with a new identity, and a stale reference is no longer treated as alive.

## Run this example

`pnpm build`

`node dist/examples/basics.js`

## Source

[https://github.com/VitProg/forge-ecs/blob/main/examples/basics.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/basics.ts)

<details>
<summary>Full source</summary>

Complete source code follows.

```typescript
import { component, createWorld } from '../src/index.js';

const Position = component(() => {
    return { x: 0 };
});
const ecs = createWorld();

ecs.types.component(Position);
ecs.initialize();

const first = ecs.newEntity()
    .set(Position, { x: 4 });
const savedGid = first.gid;

if (ecs.resolve(savedGid) !== first || !first.isAlive) {
    throw new Error('Entity GID did not resolve in its world');
}

first.destroy();
const replacement = ecs.newEntity()
    .set(Position, { x: 8 });

if (replacement.id !== first.id || replacement.generation === first.generation) {
    throw new Error('Reused entity slot did not advance generation');
}

if (ecs.resolve(savedGid) !== undefined || first.isAlive) {
    throw new Error('A stale GID or entity became live again');
}

ecs.dispose();
console.log('basics: typed registration, GID resolution, generation reuse');
```

</details>
