# World catalog and optional metadata

Metadata provides display names and descriptions for types and systems. The world catalog lets tools read registered definitions on demand.

```ts
const Position = component(
    () => {
        return { x: 0, y: 0 };
    },
    {
        name: 'Position',
        description: 'World-space coordinates, in metres.',
    },
);

const Movement = createSystem(updateMovement, {
    name: 'Movement',
    description: 'Updates positions using velocity.',
});
```

Names and descriptions are optional. Components, tags, numeric/Multi definitions, relations, events, resources and state accept the same descriptor metadata. System lifecycle objects can also provide `name` and `description` directly. Metadata does not change token identity or serialization `stableId`.

`world.getCatalog()` returns snapshots of registered `descriptors`, `resources`, `events`, `states` and `systems`. It includes state aliases and definitions registered after world creation. It does not expose live mutable registry tables or invoke component factories. The world remains the owner of all registrations.

`world.systems.getRegistrations()` returns system IDs, phase, order, sequence and optional metadata. IDs distinguish separate registrations, including registrations of the same function.

`world.systems.observeExecutions(observer)` returns an unsubscribe function. Observation reports actual synchronous calls with registration metadata, duration and an error when the call throws. Observer exceptions are isolated; application errors and `this` remain unchanged. Rate-limited systems report actual inner invocations, and event systems report actual handlers.

Profiling installs wrappers only while subscribed. The last unsubscribe restores original callbacks. Without observation, the execution loops are unchanged and clocks are not read. Callbacks should remain read-only and inexpensive.
