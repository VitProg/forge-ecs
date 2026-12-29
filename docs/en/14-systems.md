# Systems and execution order

[Full guide](index.md) · API **0.5.0**

Systems apply application rules to entity data. Use them to keep behavior separate from storage and to control ordering, event handling, setup, and cleanup. The host calls the `update`, `fixed`, `late`, and `render` stages when appropriate. The world does not start an automatic loop. System `init` and `destroy` are lifecycle callbacks, not frame stages.

```ts
// doc-check: system-factories
import {
    all,
    component,
    createWorld,
    createSystem,
    createCallOnceSystem,
    createEventSystem,
    event,
} from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});
const damage = event<{ amount: number }>();
const ecs = createWorld();

ecs.types.component(Position);

let disposed = false;
let received = 0;
const movement = createSystem({
    createContext(current) {
        return {
            query: current.query(all(Position)),
        };
    },
    init(context, current) {
        void context;
        void current;
    },
    update(context, dt, current) {
        context.query
            .forEachStableComponents((position) => {
                position.x += dt;
            });
        void current;
    },
    destroy(context, current) {
        disposed = true;
        void context;
        void current;
    },
});
const once = createCallOnceSystem((current) => {
    current.newEntity()
        .ensure(Position);
});
const onDamage = createEventSystem(damage, {
    handle(payload, current) {
        received += payload.amount;
        void current;
    },
});

ecs.systems.addUpdate(movement, 100);
ecs.systems.addCallOnce(once);
ecs.systems.addEventReceiver(damage, onDamage, 200);
ecs.initialize();
ecs.sendEvent(damage, { amount: 5 });
ecs.update(0.5);

if (
    ecs.query(all(Position))
        .one()
        ?.read(Position).x !== 0.5 ||
    received !== 5
) {
    throw Error('Systems');
}

ecs.dispose();

if (!disposed) {
    throw Error('Destroy');
}
```

`createSystem` accepts a stateless `(dt, ecs) => void` callback, a simple lifecycle object, or a context definition with `createContext(ecs)`, `init(context, ecs)`, `update(context, dt, ecs)`, and `destroy(context, ecs)`. Context fields are inferred from the factory return value. The context is created once for each system registration during initialization, after every feature pass has completed. Reusing the same descriptor in another world creates an independent context. `createCallOnceSystem` accepts one-time lifecycle work. `createEventSystem(damage, handler)` infers the payload from its event descriptor and does not subscribe until passed to `addEventReceiver`.

In a context definition, `update` is required and `init`/`destroy` are optional. Unknown hook names, missing required hooks, and incompatible callback parameters are rejected when the descriptor is declared. Keep mutable caches in the returned context rather than on a shared descriptor. `createSystem` returns an opaque system descriptor for this form, and the registry creates a private runner for each registration.

Regular functions and objects can also be passed directly. One alternative to a factory is an object using `satisfies System`. It contextually types parameters and checks the contract.

Order must be finite. Equal values retain registration order. Register all systems before `initialize`.

| Registration                               | Host call                   | Automatic state dispatch  |
| ------------------------------------------ | --------------------------- | ------------------------- |
| `addUpdate(system, order?)`                | `ecs.update(dt)`            | After a successful stage. |
| `addFixed(system, order?)`                 | `ecs.fixed(dt)`             | No.                       |
| `addLate(system, order?)`                  | `ecs.late(dt)`              | After a successful stage. |
| `addRender(system, order?)`                | `ecs.render(dt)`            | No.                       |
| `addCallOnce(system, order?)`              | `init` during `initialize`  | No separate frame stage.  |
| `addRateLimitedUpdate(hz, system, order?)` | Inside update               | Shared update barrier.    |
| `addEventReceiver(def, handler, order?)`   | Receiver read during update | Shared update barrier.    |

`dt` is a finite nonnegative number. The host chooses the time unit, usually seconds. The ECS does not run an automatic fixed step or use a global Time value. Calling `ecs.systems.update(dt)` directly does not run the state barrier. Usually use the World facade.

Systems initialize in combined order/registration order and are released in reverse order. If initialization fails, systems whose initialization has started are closed, including the failing system. Re-entering the same stage from its callback is rejected. An exception releases the running guard. An update error stops the rest of the stage and skips the automatic dispatch afterward.

## One-time work

```ts
ecs.systems.addCallOnce((world) => {
    /* Create the initial scene. */
});
ecs.systems.addCallOnce({
    init: (world) => {
        /* Create a resource. */
    },
    destroy: (world) => {
        /* Release owned data. */
    },
});
```

## Rate limiting

`addRateLimitedUpdate(10, system)` accumulates `dt` until 0.1 seconds and passes all accumulated time in **one** call, then resets the accumulator. A large `dt` does not cause multiple catch-up steps. `dt = 0` does not call the inner system. `hz <= 0` means once for every positive `dt`. `hz` must be finite.

## System receiver

```ts
ecs.systems.addEventReceiver(
    damage,
    (payload, world) => {
        // payload has the event type, without .value.
    },
    200,
);
```

You can also pass `{ handle, init?, destroy? }`. The receiver is created before inner `init` and is closed even when `init`/`destroy` throws. System ordering determines whether the handler sees events sent earlier in the update.

A state `changedEvent` sent by the automatic barrier **at the end** of update is available to the receiver system on its next run. For same-frame UI, read a separate receiver after `ecs.update`, or use `late` with attention to order.

## Execution order and stage boundaries

`addUpdate`, `addFixed`, `addLate`, `addRender`, `addCallOnce`, `addRateLimitedUpdate`, and `addEventReceiver` return the same `SystemRegistry` for fluent registration. Add every system before `ecs.initialize()`. The registry sorts by finite `order`. Ties follow registration order. Calls within one stage have stable ordering.

`ecs.update(dt)` runs update systems and then one `state.dispatch()` if the pass finishes normally. `ecs.late(dt)` has the same barrier after late systems. `fixed` and `render` run only their group. Calling `ecs.systems.update(dt)` directly skips the world barrier, so host code should usually call the world facade. The ECS does not define the fixed/render rate, clock, or catch-up policy.

Every system context is created during bootstrap, after all features register their types, state, services, and systems. Its `init(context, ecs)` then runs. During dispose, `destroy(context, ecs)` runs in reverse order for each system whose context was created, even if its init hook threw. Destroy errors are collected in an `AggregateError`. An update error stops the current group, releases its guard, and skips that group's next state barrier.

A stage cannot re-enter itself from its callback. Other operations that require a world safe point cannot be called from callbacks either. Pass intent between stages through an event or state instead of calling `ecs.load`, `ecs.reset`, or `ecs.dispose` inside a system.

`addRateLimitedUpdate(hz, system)` stores an accumulator in that registration's wrapper. When an interval is reached, it passes accumulated `dt` in one call and clears the accumulator. A large step is not split into several calls. `hz` must be finite. With `hz <= 0`, the inner system runs for every positive `dt`.

`addEventReceiver(def, handler, order)` registers a receiver in `init` and closes it in `destroy`, including on an error path. A system can send an event and a later receiver in the same update group can handle it, if the receiver is ordered after the sender and the event existed when its `forEach` began. A record sent from inside that receiver callback remains beyond the end boundary of its current pass.

## Choosing a system shape

A function is convenient for a stateless update. Use a context definition when a system needs a cached query or mutable runtime data with cleanup. The returned descriptor can be reused across worlds because each registration receives an independent context. All system forms must still be added to a stage or receiver group before `ecs.initialize()`.

An event system's `handle` receives the payload directly, without `EventRecord`. Lifecycle `init` can configure the handler, and `destroy` should release resources it owns. The `createEventSystem(def, system)` factory uses the descriptor for the compile-time payload type, but subscription begins only after `addEventReceiver`. Do not replace a stable event descriptor with a new descriptor that has the same payload type. Runtime channels are indexed by descriptor token.

Keep callback work small and do not expect an event record to be delivered again after an exception. A receiver advances its cursor before the handler, so rerunning the stage does not replay a record whose handling began. Put retryable work in durable state/resources or model retries explicitly.

---

[← Events](13-events.md) · [Contents](index.md) · [Features and bootstrap →](15-features.md)
