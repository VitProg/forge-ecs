# Features and world startup

[Full guide](index.md) · API **0.4.0**

A feature groups the types, state, services, and systems that make up one part of an application, such as movement, combat, or UI logic. Use features when these pieces should be registered together during world startup. A feature is a logic module, not a scene or renderer. Bootstrap registers each phase across all features before initializing systems.

```ts
// doc-check: features
import { all, component, createWorld, FeatureBase } from '@forge-ecs/core';
import type { World } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});

class MovementFeature extends FeatureBase {
    override registerTypes(world: World): void {
        world.types.component(Position);
    }

    override registerSystems(world: World): void {
        world.systems.addUpdate((dt, current) => {
            current.query(all(Position))
                .forEachStableComponents((p) => {
                    p.x += dt;
                });
        });
    }
}

const ecs = createWorld()
    .addFeature(new MovementFeature());

ecs.initialize();

const e = ecs.newEntity()
    .ensure(Position);

ecs.update(1);

if (e.read(Position).x !== 1) {
    throw Error('Feature');
}

ecs.dispose();
```

`ecs.addFeature(feature)` and `ecs.features.add(feature)` register a feature. `FeatureBase` provides four overridable methods:

1. `registerTypes` for components/tags/Multi/relations.
2. `registerState` for CoreState nodes.
3. `registerServices` for resources and adapters.
4. `registerSystems` for stages and receivers.

Bootstrap visits **every feature once per phase**. First all types are registered, then all state, then services, then systems. System initialization follows. A service can access state from another feature regardless of the order of their `registerServices` methods because that state was registered in its own phase. Complex service-to-service dependencies still require explicit ordering or separated responsibilities.

The default ID is the class constructor. Two instances of one class count as duplicates. To intentionally repeat a class, define `override readonly id: object = {};` and keep its registered data independent. Dynamic feature toggles/removal after initialize are not implemented.

Cleanup lifecycle hooks belong to systems, state, and resources. `FeatureBase` has no `destroy` of its own. A bootstrap error causes the world to dispose and attempt cleanup.

## Bootstrap passes and extension contracts

Each `FeatureBase` method receives the same `World`. The registry calls `registerTypes` on all features, then `registerState` on all, then `registerServices` on all, and finally `registerSystems` on all. Afterward, `SystemRegistry.initialize()` runs system initialization. These are four separate passes, not four callbacks for each feature in sequence.

This order defines practical boundaries:

- `registerTypes` declares component, tag, Multi, and relation descriptors. It must finish the schema before `world.initialize()` and must not create entities.
- `registerState` registers state descriptors and their instances in CoreState. Every service pass can see state registered by every feature.
- `registerServices` builds service adapters and installs them through `world.setResource`. Services from earlier features in this pass may already be registered, but order still follows feature registration. Avoid hidden circular service dependencies.
- `registerSystems` only adds systems to the registry. When system `init` runs, all service passes have finished.

Register shared contracts in a shared feature or in the feature that owns them. Connect consumers through an event descriptor or a typed service. For example, a movement feature can send `DamageRequested`, while a health feature subscribes and updates its state. The sender then knows only the event payload, not a specific health class. If a consumer needs a synchronous result, use a service with an explicit method.

A feature belongs to one world and does not have an independent lifecycle container. `FeatureRegistry.add` allows one feature per `id`. By default, that is the class constructor. Repeating an instance of the same class requires an intentionally overridden object ID and independent descriptors/services, or runtime token/resource conflicts can occur. Dynamic additions are forbidden after initialization begins.

If a pass or system initialization fails, `World.initialize()` calls `World.dispose()` and rethrows the original error. Cleanup attempts lifecycle cleanup for systems, state, and owned resources. Do not expect an incomplete `registerServices` call to be rolled back through a feature method. `FeatureBase` has no `destroy` hook. For resources with side effects, use descriptor `onDelete` and world ownership, or make registration locally safe to repeat.

## A service, event, and state across two features

```ts
// doc-check: arch-feature-service-event-state
import {
    createWorld,
    event,
    FeatureBase,
    resource,
    state,
    StateBase,
} from '@forge-ecs/core';
import type { World } from '@forge-ecs/core';

const addPoints = event<{ amount: number }>();
const pointsService = resource<{
    request(amount: number): void;
}>();

class PointsState extends StateBase<1, { total: number }> {
    constructor() {
        super({ total: 0 }, 1);
    }

    add(amount: number): void {
        this.setField('total', this.read().total + amount, 1);
    }
}

const pointsState = state(PointsState, { stableId: 'game.points' });

class PointsFeature extends FeatureBase {
    override registerState(world: World): void {
        world.state.register(pointsState);
    }

    override registerSystems(world: World): void {
        world.systems.addEventReceiver(addPoints, (payload, current) => {
            current.state.get(pointsState)
                .add(payload.amount);
        });
    }
}

class PointsServiceFeature extends FeatureBase {
    override registerServices(world: World): void {
        world.setResource(pointsService, {
            request(amount) {
                world.sendEvent(addPoints, { amount });
            },
        });
    }
}

const ecs = createWorld()
    .addFeature(new PointsServiceFeature())
    .addFeature(new PointsFeature());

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
    throw Error('Feature passes must register state before services');
}

display.dispose();
ecs.dispose();
```

This intentionally adds the service feature before the state feature. All state registrations run before the service pass, so the service can send a request after bootstrap. The command travels through an event, a receiver system changes state, and the world update barrier publishes its changed event for the display receiver. The features do not reference each other's classes.

---

[← Systems and stages](14-systems.md) · [Contents](index.md) · [State →](16-state.md)
