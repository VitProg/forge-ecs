# Snapshots and loading

[Full guide](index.md) · API **0.4.0**

Use snapshots when an application needs to persist and later restore world data with its schema registered explicitly. `World.save` returns a JSON string containing a logical snapshot, version 1. `World.load` accepts the string and an optional `(world) => void` callback for restoring game caches.

```ts
// doc-check: snapshot
import {
    all,
    component,
    createWorld,
    flatCodec,
    numericComponent,
    I32,
} from '@forge-ecs/core';

const Position = component(
    () => {
        return { x: 0, y: 0 };
    },
    {
        stableId: 'position.v1',
        codec: flatCodec({ x: 0, y: 0 }),
    },
);
const Score = numericComponent({ value: I32 }, { stableId: 'score.v1' });

function makeWorld() {
    const w = createWorld();

    w.types.component(Position)
        .component(Score);
    w.initialize();

    return w;
}

const source = makeWorld();
const old = source.newEntity()
    .set(Position, { x: 7, y: 3 })
    .set(Score, { value: 42 });
const json = source.save();
const loaded = makeWorld();

loaded.load(json);

let found = 0;

loaded.query(all(Position, Score))
    .forEachComponents((p, score) => {
        if (p.x !== 7 || score.value !== 42) {
            throw Error('Snapshot');
        }

        found++;
    });

if (found !== 1 || loaded.isAlive(old.gid)) {
    throw Error('World identity');
}

source.dispose();
loaded.dispose();
```

## What the snapshot contains

| Data                               | Condition                                         |
| ---------------------------------- | ------------------------------------------------- |
| entities, id/generation            | Live entities are saved, including empty entities |
| Components, tags, Multi, relations | Only descriptors with an explicit `stableId`      |
| state                              | Registered state descriptors with a `stableId`    |
| Resources                          | Owned resources with a `stableId`                 |
| event queues/receivers             | Not saved                                         |
| systems/features/subscriptions     | Not saved or recreated by load                    |
| dirty masks/runtime handles        | Not part of logical data serialization            |
| state.resource aliases             | Not duplicated as owned resources                 |

The receiving world must register schemas in advance. Unknown or duplicate IDs and invalid payloads are rejected. State requires an exact match of the set of schemas being saved. Resources with a load schema must already exist in the receiving world.

## flatCodec

`flatCodec(template)` is suitable for flat records containing strings, numbers, booleans, or null. It defines a known shape and validates unknown input. Nested collections, unions, runtime handles, EntityGID values, and classes require a custom Codec.

Without an explicit codec, a regular component can remember the flat shape of a previously created value, but a new empty world does not know that shape yet. The factory is not called just to inspect a schema. For reliable loading into a cold world, specify `flatCodec` or a custom codec. `numericComponent` already has an explicit schema and a default validating codec.

## Custom Codec

```ts
// doc-check: custom-codec
import { all, component, createWorld } from '@forge-ecs/core';
import type { Codec, EntityGID } from '@forge-ecs/core';

interface FollowData {
    target: EntityGID;
}

const followCodec: Codec<FollowData> = {
    write: (value, context) => {
        return { target: context.encodeGid(value.target) };
    },
    read: (raw, context) => {
        if (typeof raw !== 'object' || raw === null || !('target' in raw)) {
            throw new TypeError('Invalid follow payload');
        }

        return { target: context.decodeGid(raw.target) };
    },
};
const Follow = component<FollowData>(
    () => {
        throw Error('follow requires an explicit Set with a valid target');
    },
    { stableId: 'follow.v1', codec: followCodec },
);
const ecs = createWorld();

ecs.types.component(Follow);
ecs.initialize();

const target = ecs.newEntity();

ecs.newEntity()
    .set(Follow, { target: target.gid });

const oldGid = target.gid;

ecs.load(ecs.save());
ecs.query(all(Follow))
    .forEachComponents((follow) => {
        if (!ecs.resolve(follow.target) || ecs.isAlive(oldGid)) {
            throw Error('gid fixup');
        }
    });
ecs.dispose();
```

`Codec.write` receives a typed value and `CodecContext`, then returns serializable data. `read` receives `unknown` and must validate its shape and return a valid value. `encodeGid` and `decodeGid` validate references and restore them in the receiving world's epoch. A world Symbol is not transferred directly into JSON.

## Load sequence

1. Validate the safe point, JSON envelope, schemas, IDs/generations, codecs, state, and resources.
2. Clear old entities and queues, then change the epoch.
3. Create wrappers and install new data with lifecycle processing.
4. Restore resources and state while preserving state instance and alias identity.
5. Run state `onRestored` hooks and the load callback.

A JSON or codec validation error before clearing preserves the old entities. A lifecycle or restore error after application starts triggers cleanup of restored entities. The previous world is not automatically restored, and state/resources do not have a fully atomic rollback. For untrusted external JSON, also limit its size and entity count at the application level.

Run `save`, `load`, `reset`, and `dispose` at a **safe point**, outside queries, lifecycle hooks, system callbacks, state dispatch, and event reads. For example, the UI can submit a save request, and the host can call `ecs.save` after `ecs.update`. Calling save from an update system is rejected even if that system did not start a query.

## Schema, codec, and ownership boundaries

`stableId` is part of the persisted schema, not a runtime lookup key. Set it only when a specific descriptor must survive serialization. Two descriptors with the same stable ID conflict in one world. The receiving world must register the corresponding descriptors in advance. Renaming an ID changes the format and requires an application-level migration decision.

A Codec implements `write(value, context)` and `read(raw, context)`. Since `read` receives `unknown`, it must validate object type, required fields, numeric bounds, and references. The returned value must be valid for the runtime component or state. A codec must not create native resources and cannot assume JSON came only from trusted saves. For entity references, use `context.encodeGid` and `context.decodeGid` to restore the generation and the receiving world's new epoch.

Validation runs before old entities are cleared. Envelope, unknown stable ID, and codec errors preserve the current world. Application begins after that boundary. Lifecycle hooks, state restore, or the callback may throw, and a complete rollback is not guaranteed. Keep codecs pure and validating. Create native ownership in regular lifecycle hooks that have matching cleanup. `onRestored` is for rebuilding derived caches. The `load` callback receives the ready world for final integration.

A snapshot includes only explicitly persisted logical values. Event queues and receivers, systems, feature instances, and runtime handles are not restored from JSON. Reconnect host integrations during normal bootstrap in a new process. When loading an existing world, its registered features and systems remain the same, and entity-derived caches should be rebuilt after the epoch changes.

## Validate a custom codec before application

```ts
// doc-check: arch-snapshot-codec-validation
import { all, component, createWorld } from '@forge-ecs/core';
import type { Codec } from '@forge-ecs/core';

interface Settings {
    volume: number;
}

const settingsCodec: Codec<Settings> = {
    write(value) {
        return { volume: value.volume };
    },
    read(raw) {
        if (
            typeof raw !== 'object' ||
            raw === null ||
            !('volume' in raw) ||
            typeof raw.volume !== 'number' ||
            !Number.isFinite(raw.volume) ||
            raw.volume < 0 ||
            raw.volume > 1
        ) {
            throw new TypeError('Invalid settings snapshot');
        }

        return { volume: raw.volume };
    },
};
const Settings = component(
    () => {
        return { volume: 0.5 };
    },
    { stableId: 'example.settings.v1', codec: settingsCodec },
);
const ecs = createWorld();

ecs.types.component(Settings);
ecs.initialize();

const entity = ecs.newEntity()
    .set(Settings, { volume: 0.8 });
const validSnapshot = ecs.save();
const invalidSnapshot = validSnapshot.replace('0.8', '4');

try {
    ecs.load(invalidSnapshot);

    throw Error('Invalid codec input must fail');
} catch (error) {
    if (!(error instanceof TypeError)) {
        throw error;
    }
}

if (
    !ecs.isAlive(entity.gid) ||
    ecs.query(all(Settings))
        .one()
        ?.read(Settings).volume !== 0.8
) {
    throw Error('Validation must happen before clearing the current world');
}

ecs.dispose();
```

This example intentionally changes a scalar inside the JSON and demonstrates the guarantee for pre-application validation only. It does not claim that lifecycle hooks are transactional after restoration begins. For a real format, validate every field against domain rules and version `stableId` when making incompatible schema changes.

---

[← Detailed state changes](17-detailed-state.md) · [Contents](index.md) · [Errors, ownership, and cleanup →](19-errors-and-ownership.md)
