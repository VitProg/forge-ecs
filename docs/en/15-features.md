# Features and world startup

[Full guide](index.md) · API **0.5.0**

A feature groups the types, state, services, and systems that make up one part of an application, such as movement, combat, or UI logic. Use features when these pieces should be registered together during world startup. A feature is a logic module, not a scene or renderer. Bootstrap registers each phase across all features before initializing systems.

```ts
// doc-check: features
import { all, component, createFeature, createWorld } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});
const MovementFeature = createFeature({
    registerTypes(ecs) {
        ecs.types.component(Position);
    },
    registerSystems(ecs) {
        ecs.systems.addUpdate((dt, current) => {
            current.query(all(Position))
                .forEachStableComponents((position) => {
                    position.x += dt;
                });
        });
    },
});
const ecs = createWorld()
    .addFeature(MovementFeature);

ecs.initialize();

const entity = ecs.newEntity()
    .ensure(Position);

ecs.update(1);

if (entity.read(Position).x !== 1) {
    throw new Error('Feature bootstrap failed');
}

ecs.dispose();
```

`ecs.addFeature(feature)` and `ecs.features.add(feature)` register a descriptor returned by `createFeature`. Its hooks are optional:

1. `registerTypes` for components/tags/Multi/relations.
2. `registerState` for typed state descriptors.
3. `registerServices` for resources and adapters.
4. `registerSystems` for stages and receivers.

Bootstrap visits **every feature once per phase**. First all types are registered, then all state, then services, then systems. System initialization follows. A service can access state from another feature regardless of the order of their `registerServices` methods because that state was registered in its own phase. Complex service-to-service dependencies still require explicit ordering or separated responsibilities.

A feature descriptor is identified by its object identity. Registering the same descriptor twice in one World is rejected, while the descriptor can be reused in another World. Keep mutable per-world runtime data in state, resources, or system contexts. Dynamic feature toggles and removal after initialization are not implemented.

Feature descriptors describe setup and do not own per-world lifecycle state. Cleanup hooks belong to systems, state, and owned resources. A bootstrap error causes the world to dispose and attempt cleanup.

## Bootstrap passes and extension contracts

Each defined hook receives the same `World`. The registry calls `registerTypes` on all features, then `registerState` on all, then `registerServices` on all, and finally `registerSystems` on all. Afterward, `SystemRegistry.initialize()` creates system contexts and runs system initialization. These are four separate passes, not four callbacks for each feature in sequence.

This order defines practical boundaries:

- `registerTypes` declares component, tag, Multi, and relation descriptors. It must finish the schema before `world.initialize()` and must not create entities.
- `registerState` registers state descriptors and their instances with the world state registry. Every service pass can see state registered by every feature.
- `registerServices` builds service adapters and installs them through `world.setResource`. Services from earlier features in this pass may already be registered, but order still follows feature registration. Avoid hidden circular service dependencies.
- `registerSystems` only adds systems to the registry. When system `init` runs, all service passes have finished.

Register shared contracts in a shared feature or in the feature that owns them. Connect consumers through an event descriptor or a typed service. For example, a movement feature can send `DamageRequested`, while a health feature subscribes and updates its state. The sender then knows only the event payload, not a specific health class. If a consumer needs a synchronous result, use a service with an explicit method.

A feature descriptor can be installed into multiple worlds. Within one world, the same descriptor can be added only once. There is no custom string ID or feature instance cache. Dynamic additions are forbidden after initialization begins.

If a pass or system initialization fails, `World.initialize()` calls `World.dispose()` and rethrows the original error. Cleanup attempts lifecycle cleanup for systems, state, and owned resources. A partially completed service registration has no feature-level rollback hook. For resources with side effects, use descriptor `onDelete` and world ownership, or make registration safe against partial bootstrap.

## A service, event, and state across two features

```ts
// doc-check: arch-feature-service-event-state
import { createFeature, createWorld, event, resource, state } from '@forge-ecs/core';

const addPoints = event<{ amount: number }>();
const pointsService = resource<{
    request(amount: number): void;
}>();
const pointsState = state({
    stableId: 'game.points',
    createData() {
        return { total: 0 };
    },
    actions(context) {
        return {
            add(amount: number) {
                context.set('total', context.read().total + amount);
            },
        };
    },
});
const PointsFeature = createFeature({
    registerState(ecs) {
        ecs.state.register(pointsState);
    },
    registerSystems(ecs) {
        ecs.systems.addEventReceiver(addPoints, (payload, current) => {
            current.state.get(pointsState)
                .actions.add(payload.amount);
        });
    },
});
const PointsServiceFeature = createFeature({
    registerServices(ecs) {
        ecs.setResource(pointsService, {
            request(amount) {
                ecs.sendEvent(addPoints, { amount });
            },
        });
    },
});
const ecs = createWorld()
    .addFeature(PointsServiceFeature)
    .addFeature(PointsFeature);

ecs.initialize();

const display = ecs.registerEventReceiver(pointsState.changedEvent);

ecs.getResource(pointsService)
    .request(4);
ecs.update(0);

let shownTotal = -1;

display.forEach((record) => {
    shownTotal = record.value.state.read().total;
});

if (shownTotal !== 4) {
    throw new Error('Feature passes must register state before services');
}

display.dispose();
ecs.dispose();
```

This intentionally adds the service feature before the state feature. All state registrations run before the service pass, so the service can send a request after bootstrap. The command travels through an event, a receiver system changes state, and the world update barrier publishes its changed event for the display receiver. The features do not reference each other's classes.

---

[← Systems and stages](14-systems.md) · [Contents](index.md) · [State →](16-state.md)
