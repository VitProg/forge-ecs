# Stable schemas and GID codecs

[← Back to examples](../examples.md)

## Purpose

Defines a component with `stableId` and a custom codec that serializes an entity reference through `encodeGid` and `decodeGid`.

## How it works

1. Define stable component IDs and a codec that encodes and decodes entity GIDs.
2. Create a target and follower, store the target GID, then save the world.
3. Load into a new world and verify the link; submit an unsupported version and check it is rejected before apply.

## Expected result

The program checks round-trip identity and rejects malformed snapshot data before it can create invalid references.

## Run this example

`pnpm build`

`node dist/examples/snapshots.js`

## Source

[https://github.com/VitProg/forge-ecs/blob/main/examples/snapshots.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/snapshots.ts)

<details>
<summary>Full source</summary>

Complete source code follows.

```typescript
import { all, component, createWorld, flatCodec } from '../src/index.js';
import type { Codec, EntityGID } from '../src/index.js';

interface FollowData {
    target: EntityGID;
}
const Follow = component<FollowData>(
    () => {
        throw new Error('Follow requires an explicit target');
    },
    {
        stableId: 'example.follow.v1',
        codec: {
            write(value, context) {
                return { target: context.encodeGid(value.target) };
            },
            read(raw, context) {
                if (typeof raw !== 'object' || raw === null || !('target' in raw)) {
                    throw new TypeError('Invalid follow snapshot');
                }

                return { target: context.decodeGid((raw as { target: unknown }).target) };
            },
        } satisfies Codec<FollowData>,
    },
);
const Name = component(
    () => {
        return { value: '' };
    },
    { stableId: 'example.name.v1', codec: flatCodec({ value: '' }) },
);

function makeWorld() {
    const ecs = createWorld();

    ecs.types.component(Follow)
        .component(Name);
    ecs.initialize();

    return ecs;
}
const source = makeWorld();
const target = source.newEntity()
    .set(Name, { value: 'target' });
const follower = source
    .newEntity()
    .set(Name, { value: 'follower' })
    .set(Follow, { target: target.gid });
const json = source.save();
const loaded = makeWorld();

loaded.load(json);
const restored = loaded.query(all(Follow))
    .one();

const restoredTarget = restored
    ? loaded.resolve(restored.read(Follow).target)
    : undefined;
const restoredName = restoredTarget?.read(Name).value;

if (!restored || restoredName !== 'target') {
    throw new Error('GID codec did not restore a link into the destination world');
}

let invalidRejected = false;

try {
    loaded.load('{"version":999}');
} catch {
    invalidRejected = restored.isAlive;
}

if (!invalidRejected || !follower.isAlive) {
    throw new Error('Invalid load mutated a live world');
}

source.dispose();
loaded.dispose();
console.log('snapshots: stable schemas, GID codec and pre-apply validation');
```

</details>
