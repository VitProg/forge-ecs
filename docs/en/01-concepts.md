# Core Concepts

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Full guide](index.md) · API **0.4.0**

**World** is an independent container for entities, data, systems, and events. Multiple worlds do not share entities or resources. A world is not a global singleton.

**Entity** is the identity of a game object. It does not contain game logic. Position, velocity, health, and flags are attached separately.

A **component** holds data of one type on an entity. A **tag** records presence only. **Multi** holds several records of one type on one entity. A **relation** is a directed link to another entity.

A **Query** selects live entities based on type presence and absence. A **System** processes data during a host stage. A **Feature** groups type, state, service, and system registration.

An **event** sends typed messages to independent receivers. **State** holds feature/game-level data and groups its changes into notifications. Component storage and state serve different needs. State dirty tracking does not automatically track writes to components.

The host application owns the window, PixiJS, physics, input, game loop, pause, and file persistence. The ECS does not start a timer or `requestAnimationFrame` by itself.

## Choosing where data belongs

| Need                             | ForgeECS mechanism | Why                                                                       |
| -------------------------------- | ------------------ | ------------------------------------------------------------------------- |
| Position of every projectile     | Component          | The value belongs to a specific entity and participates in queries.       |
| A "dead" flag                    | Tag                | Presence matters, not payload.                                            |
| Several hits during a frame      | Multi component    | One entity has several records of the same schema.                        |
| A link to an owner               | Relation           | The target has a lifetime, and links participate in graph queries.        |
| A shared renderer or clock       | Resource           | One service per world instead of one instance per entity.                 |
| A damage command                 | Event              | Independent receivers can read the message.                               |
| Score, selected weapon, settings | State              | Setters, dirty-section accumulation, and change notifications are useful. |

A `health` field does not determine the mechanism by itself. Health for thousands of NPCs fits components. Aggregated HUD state may belong in state. An adapter updates state after applying game changes so the UI does not need to scan entities itself.

## The smallest lifecycle

```ts
// doc-check: core-concepts
import { all, component, createWorld } from 'forge-ecs';

const Health = component(() => {
    return { value: 100 };
});
const ecs = createWorld();

ecs.types.component(Health);
ecs.initialize();

const entity = ecs.newEntity()
    .ensure(Health);

ecs.query(all(Health))
    .forEachComponents((value) => {
        value.value -= 10;
    });

if (entity.read(Health).value !== 90) {
    throw new Error('Component value was not updated');
}

ecs.dispose();
```

Here, the `health` descriptor is the schema key, the entity owns a record, and `value` in the callback is the component record itself. These three objects serve different purposes. Variable names can change because component lookup does not use strings.

## What does not happen automatically

- Adding a component does not create a visual object or physics body without the relevant hooks or application systems.
- Writing a component does not send a state changed event. Those are separate contracts.
- Creating a system does not register it in the world. A factory defines types, while `ecs.systems.addUpdate` connects its execution.
- `createWorld` does not start a game loop. The host drives the stages.

---

[Contents](index.md) · [Installation and setup →](02-installation.md)
