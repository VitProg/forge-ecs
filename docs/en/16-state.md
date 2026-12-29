# State

[Full guide](index.md) · API **0.4.0**

State is intended for feature-level data such as a player profile, inventory, progress, and settings. It does not require an entity and has no React dependency.

```ts
// doc-check: state
import { createWorld, state, StateBase } from '@forge-ecs/core';

enum PlayerDirty {
    none = 0,
    health = 1,
    fuel = 2,
    all = health | fuel,
}

class PlayerState extends StateBase<PlayerDirty, { health: number; fuel: number }> {
    constructor() {
        super({ health: 100, fuel: 50 }, PlayerDirty.all);
    }

    setHealth(value: number): void {
        this.setField('health', value, PlayerDirty.health);
    }

    setFuel(value: number): void {
        this.setFieldApprox('fuel', value, PlayerDirty.fuel, 0.001);
    }
}

const playerState = state(PlayerState, { stableId: 'game.player.v1' });
const ecs = createWorld();

ecs.state.register(playerState);

const receiver = ecs.registerEventReceiver(playerState.changedEvent);

ecs.initialize();

const player = ecs.state.get(playerState);

player.setHealth(90);
player.setHealth(80);
player.setFuel(40);
ecs.state.dispatch();

let notifications = 0;

receiver.forEach((event) => {
    notifications++;

    if (event.value.dirty !== PlayerDirty.all) {
        throw Error('Dirty union');
    }

    if (event.value.state.read().health !== 80) {
        throw Error('state data');
    }
});

if (notifications !== 1 || ecs.getResource(playerState.resource) !== player) {
    throw Error('state alias');
}

ecs.dispose();
```

A state descriptor automatically exposes `changedEvent` and a `resource` alias for the same instance. `get` and `tryGet` preserve the concrete class and all user-defined methods. Registration creates the state and returns its instance. Registering the same descriptor twice is rejected. CoreState itself permits registration before dispatch while the registry is open, but applications should register state during bootstrap.

## Change tracking with StateBase

| Method                                         | Behavior                                                                   |
| ---------------------------------------------- | -------------------------------------------------------------------------- |
| read()                                         | Shallow `Readonly<Data>`, a live reference                                 |
| mutable()                                      | Explicit mutable access; call `markChanged` after manual writes            |
| setField(key, value, sections)                 | Protected typed setter; compares with `Object.is`; returns whether changed |
| setFieldApprox(key, value, sections, epsilon?) | Protected numeric setter; finite values, epsilon ≥ 0; default 0.0001       |
| markChanged(sections)                          | Merges dirty bits                                                          |
| markAllDirty()                                 | Marks the declared `all` mask                                              |
| hasChanges()                                   | Whether dirty changes are pending                                          |
| clearDirty()                                   | Clears the dirty mask; detailed accumulation is managed by your batch      |
| debugVersion                                   | Number of change marks, not a snapshot or frame number                     |
| debugDirtyMask                                 | Current unsigned 32-bit mask                                               |
| dispose()                                      | Overridable cleanup for owned data                                         |

The mask is limited to 32 bits and to the `all` value passed to `super`. Bits outside `all` are rejected before a field is changed. For the highest bit and combined masks, account for JavaScript's unsigned representation (`>>> 0`). Do not use an enum as an unlimited set of sections.

`ecs.state.hasChanges`, `markAllDirty`, and `dispatch` operate on all registered nodes. `dispatch` first detaches pending batches from every state, then sends them. Changes made while sending remain for the next barrier. Recursive dispatch is forbidden.

## Change notifications

`changedEvent` contains `{ state, dirty }`. `state` is a **live reference**, not a historical snapshot of fields. Two receivers may read it after further changes and observe the newer data. For logging or network transfer, send a separate immutable payload.

Preserving the identity of the state instance does not preserve the identity of the object returned by `read()` after a load. The `Data` object is replaced. Do not retain an old `const data = state.read()` across loads. Call `read()` again on the same state instance.

Low-level CoreState can work with your StateHost. The host provides `sendEvent`, `setResource`, and `deleteResource`. `CoreState.save(context)` and `prepareLoad(raw, context)` are intended for format integration. `prepareLoad` validates all schemas and returns a one-shot apply function. In a regular game, call `World.save/load` to restore entities, resources, and gids together. If `StateDef.options.onDelete` is set, it replaces the default call to `state.dispose` on close. The custom callback is responsible for all cleanup.

## Registration and safe mutation

`state(StateClass, { stableId })` creates a descriptor directly from a no-argument state class. The factory form `state(() => new StateClass(), { stableId })` remains available for closure-based creation. Every state descriptor requires a non-empty `stableId`, which is used to match state data across saved snapshots. `world.state.register(def)` calls the factory once for that world, binds the state to the world host, and returns the concrete instance. Registering the same descriptor again in the registry throws. `world.state.get(def)` requires an existing node. `tryGet(def)` returns `undefined` if the descriptor has not been registered. Use `get` where bootstrap is guaranteed and `tryGet` for optional integrations.

`read()` returns a shallow-readonly view and a live data object. This is TypeScript protection against direct top-level writes, not a runtime freeze or deeply immutable value. Change fields through StateBase setters or use `mutable()` and call `markChanged(mask)` after manual edits. A setter using `Object.is` does not mark an unchanged value. The approximate setter also validates finite numbers and epsilon.

The dirty mask is an unsigned 32-bit bit field. The `all` mask is set by the second `StateBase` constructor argument and limits the permitted sections. `setField` and `setFieldApprox` are protected convenience methods for subclasses. Use `markChanged(mask)` after a grouped manual mutation, and `markAllDirty()` for a full refresh. Do not call `clearDirty()` to manage regular UI updates. Clearing is intended for dispatch, while detailed state must manage its detached batch separately.

`world.state.dispatch()` manually performs a barrier when the application uses its own scheduling loop. In a regular loop, `world.update(dt)` and `world.late(dt)` already call it at the end of their respective stages. Before dispatch, CoreState detaches a batch for each changed node, so changes from callbacks move to the next barrier. Nested dispatch is forbidden. If sending fails, unsent batches are restored along with the dirty mask. Events that were successfully sent earlier may be delivered again on the next attempt.

The `changedEvent` payload contains a reference to the state instance and the `dirty` mask. It reports that a change occurred and which areas changed, but does not store a `Data` snapshot. If a handler needs a historical value or a transport record, create a custom event with copies of only the required fields. The `state.resource` alias points to the same instance. Do not register the alias as a second owned resource, or it will add unnecessary lifetime responsibility.

During snapshot loading, the state instance identity is preserved while `Data` is replaced. Rebuild derived caches in `onRestored()`. References previously obtained through `read()` then point to the old object. Read again. `StateDef.options.onDelete` replaces the default `state.dispose()` call when deleting a node, so a custom callback must perform the required cleanup itself.

---

[← Features and bootstrap](15-features.md) · [Contents](index.md) · [Detailed state changes →](17-detailed-state.md)
