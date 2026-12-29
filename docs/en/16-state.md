# State

[Full guide](index.md) · API **0.5.0**

State is feature-level data for profiles, inventory, progress, and settings. Define it with an object descriptor, without a state class or inheritance.

```ts
// doc-check: state
import { createWorld, state } from '@forge-ecs/core';

const Player = state({
    stableId: 'game.player.v1',
    sections: {
        Health: 1,
        Fuel: 2,
    } as const,
    createData() {
        return {
            health: 100,
            fuel: 50,
        };
    },
    actions(context) {
        return {
            damage(amount: number) {
                context.patch({ health: Math.max(0, context.read().health - amount) }, [
                    'Health',
                ]);
            },
            refuel(amount: number) {
                context.set('fuel', context.read().fuel + amount, ['Fuel']);
            },
        };
    },
});

const ecs = createWorld();
const player = ecs.state.register(Player);
const receiver = ecs.registerEventReceiver(Player.changedEvent);

ecs.initialize();
player.actions.damage(10);
player.actions.damage(10);
player.setApprox('fuel', 40, 0.001, ['Fuel']);
ecs.state.dispatch();

let notifications = 0;

receiver.forEach((entry) => {
    notifications++;

    if (entry.value.dirty !== 3 || entry.value.state.read().health !== 80) {
        throw new Error('State data or dirty mask');
    }
});

if (notifications !== 1 || ecs.getResource(Player.resource) !== player) {
    throw new Error('State alias or event barrier');
}

ecs.dispose();
```

A descriptor exposes a typed `changedEvent` and a non-owning `resource` alias. `register` returns a handle whose `actions` and data shape are inferred from the definition. Each world creates its own data, runtime context, and action object. Registering the same descriptor twice in one world is rejected.

## Data and change tracking

| Handle method                                | Behavior                                                        |
| -------------------------------------------- | --------------------------------------------------------------- |
| `read()`                                     | Shallow `Readonly<Data>` view of the current data object        |
| `patch(partial)`                             | Applies changed top-level fields and marks all sections         |
| `patch(partial, sections)`                   | Marks only the selected typed section names                     |
| `set(key, value, sections?)`                 | Type-linked field setter with `Object.is` no-op detection       |
| `setApprox(key, value, epsilon?, sections?)` | Finite numeric setter; default epsilon is `0.0001`              |
| `mutable()`                                  | Explicit mutable access; call `markChanged` after writing       |
| `markChanged(...sections)`                   | Merges named dirty bits                                         |
| `markAllDirty()`                             | Marks every declared section                                    |
| `hasChanges()`                               | Reports pending dirty data                                      |
| `clearDirty()`                               | Clears pending bits; detailed buffers use their own batch hooks |

Section names come from a `sections` object whose values are unique one-bit masks within 32 bits. Types reject unknown names. When `sections` is omitted, the descriptor uses one implicit `all` bit. `patch` with no section list marks all sections if at least one field changed. No-op `set` and approximate updates do not mark dirty. `mutable()` does not observe writes, and nested objects are not proxied or diffed.

`debugVersion` counts change marks, not frames. `debugDirtyMask` is the current unsigned 32-bit mask. World-level `hasChanges`, `markAllDirty`, and `dispatch` operate over registered states. Dispatch detaches all pending batches before sending. Mutations made during event delivery remain for the next barrier. Recursive dispatch is rejected.

## Actions and runtime context

`actions(context)` runs once for each descriptor registration in each world. Its returned methods are available from `handle.actions`. The context always reads the current data through `read()`, so action closures remain valid after snapshot load replaces the data object. Use optional `createContext()` for caches, collections, and detailed-change buffers. That runtime value is separate for each world and is not included in snapshots.

`captureDetailedChanges`, `onRestored`, and `dispose` receive the same typed context and the same runtime value. `onRestored` can rebuild derived caches after load. `dispose` runs once when the state registry is disposed. Runtime handles and callbacks are intentionally not serialized.

A previously saved `StateHandle` remains usable after `World.dispose()`. Its methods operate on detached data, while registry operations are closed and cannot retrieve or register states.

## Events, snapshots, and safe mutation

A `changedEvent` payload is `{ state, dirty }`. The `state` property is a live handle, not a historical snapshot. Two receivers may read a later value from it. Create a separate event payload when historical or transport data is required.

`read()` returns a shallow readonly view. TypeScript prevents top-level writes through that view, but it does not freeze the object at runtime. Do not retain `const data = handle.read()` across a load. The registered handle and resource alias keep their identity, while the `Data` object is replaced. Call `read()` again after load.

The default codec accepts flat records of primitive fields. Complex fields require an explicit `codec` with validating `write` and `read` methods. `world.save/load` restores state together with entities, resources, and entity references. Low-level `CoreState.save` and `prepareLoad` remain format integration tools. `prepareLoad` validates every state schema before returning a one-shot apply function.

Register states during bootstrap before `world.initialize()`. A state action may update its own data through the typed context. Avoid retaining direct mutable data references in asynchronous work. If using `mutable()`, mark the relevant section after the mutation so the normal barrier can notify consumers.

---

[← Features and bootstrap](15-features.md) · [Contents](index.md) · [Detailed state changes →](17-detailed-state.md)
