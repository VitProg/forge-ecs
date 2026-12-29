# World and Entity Lifetimes

[Full guide](index.md) · API **0.5.0**

A world owns its entities and gives their IDs a lifetime. Use a saved `EntityGID` for a deferred command, relation, or reference that may outlive the current operation. This chapter explains how reset, loading, destruction, and slot reuse affect that identity.

```ts
const ecs = createWorld();

// Equivalent construction: new World().
ecs.initialize();

const entity = ecs.newEntity();
const gid = entity.gid;
const same = ecs.resolve(gid);

// Entity | undefined.
entity.destroy();
console.log(ecs.isAlive(gid)); // false.
ecs.dispose();
```

`Entity.id` is a slot index. A slot may be reused after destruction. Store a long-lived reference as `EntityGID`, not as a bare numeric ID.

A GID contains `world: symbol`, `epoch`, `id`, and `generation`. The world identity prevents using a reference in a different world. The generation prevents a removed entity from being mistaken for a new object with the same ID. The epoch prevents references from before reset/load from being reused. A GID is created lazily, frozen, and does not change when a slot is reused.

| API                              | Result and purpose                                                               |
| -------------------------------- | -------------------------------------------------------------------------------- |
| `ecs.newEntity()`                | Creates an `Entity`.                                                             |
| `ecs.entityCount`                | Number of live entities. It scans slots, so avoid it in hot loops unless needed. |
| `entity.id / generation / epoch` | Readonly identifiers for the current lifetime.                                   |
| `entity.gid`                     | Immutable external reference.                                                    |
| `entity.isAlive`                 | Whether this exact wrapper is alive.                                             |
| `entity.belongsTo(ecs)`          | Whether the entity belongs to this world instance.                               |
| `ecs.isAlive(gid)`               | Validates the complete reference.                                                |
| `ecs.resolve(gid)`               | Returns a live `Entity` or `undefined`.                                          |
| `entity.destroy()`               | Removes data and relations and invalidates the wrapper.                          |
| `ecs.reset()`                    | Clears entities/events while retaining systems, resources, and state.            |
| `ecs.dispose()`                  | Closes the world. Repeated disposal is safe.                                     |

Destroying a stale entity from its own world does not remove a new entity with the same ID. Access to old entity data is rejected. Do not construct wrappers or GIDs manually, even if related constructors or helper methods are exported.

Reset does not mean “reset the entire game.” State values and owned resources are retained. A new game can use a separate World or explicitly reset domain data.

## Minimal complete example

```ts
// doc-check: data-world-lifetimes
import { createWorld } from '@forge-ecs/core';

const ecs = createWorld();

ecs.initialize();

const entity = ecs.newEntity();
const gid = entity.gid;

if (ecs.resolve(gid) !== entity || !entity.isAlive) {
    throw Error('New entity must resolve in its world');
}

entity.destroy();

if (ecs.resolve(gid) !== undefined || entity.isAlive) {
    throw Error('Destroyed lifetime must be stale');
}

ecs.dispose();
```

`createWorld()` returns a world that has not been initialized yet. `initialize()` opens it for use. Register descriptor types before initialization, then create entities. Do not rely on `id` as a durable identifier. It is only a slot address. For references passed between systems or stored over time, use `gid` and resolve it through the original `ecs` before use.

| Operation            | Signature                                                 | Semantics                                                                                  |
| -------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Create               | `ecs.newEntity(...entries): Entity`                       | Creates a slot and applies typed component entries when provided.                          |
| Batch create         | `ecs.newEntities(count, initializer?): readonly Entity[]` | The initializer receives `(entity, index)`. If it throws, created entities are cleaned up. |
| Resolve a reference  | `ecs.resolve(gid): Entity \| undefined`                   | Returns the current wrapper only for a matching live lifetime.                             |
| Validate a reference | `ecs.isAlive(gid): boolean`                               | Checks world, epoch, ID, and generation.                                                   |
| Destroy              | `entity.destroy(): void`                                  | Removes components, Multi, and outgoing relations, then invalidates the wrapper.           |
| Clear world          | `ecs.reset(): void`                                       | Removes entities, clears events, and increments the epoch.                                 |
| Close world          | `ecs.dispose(): void`                                     | Releases data and resources. Further world operations are forbidden.                       |

An `Entity` is a wrapper for one lifetime. `entity.isAlive` refers to that exact wrapper, not to whether the same numeric slot is currently occupied. A saved `gid` can be checked safely after destruction, while accessing data through a stale wrapper throws. Do not construct `Entity` or `EntityGID` values manually.

---

[← Descriptors and types](04-descriptors-and-types.md) · [Contents](index.md) · [Components →](06-components.md)
