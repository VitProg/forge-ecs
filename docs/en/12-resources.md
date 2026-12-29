# Resources and dependencies

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Full guide](index.md) · API **0.4.0**

A resource belongs to the world as a whole, not to an entity. Resource descriptors form a typed, world-scoped dependency registry. This is not a full IoC container.

```ts
// doc-check: resources
import { createWorld, resource } from 'forge-ecs';

interface ClockData {
    elapsed: number;
}

const clock = resource<ClockData>();
const ecs = createWorld();

ecs.setResource(clock, { elapsed: 0 });
ecs.initialize();
ecs.getResource(clock).elapsed += 0.5;

if (ecs.tryGetResource(clock)?.elapsed !== 0.5) {
    throw Error('resource');
}

ecs.deleteResource(clock);
ecs.dispose();
```

`setResource(def, value, owned = true)` stores the **passed instance**, not a shallow clone. An owned resource runs `onAdd`/`onDelete`. For a borrowed resource (`owned = false`), the library does not release it or track it as owned.

`getResource` throws when the resource is absent. `tryGetResource` returns `undefined`. `deleteResource` reports whether it removed a resource. Replacing a resource releases the old one. Setting the same instance again with the same ownership flag does not cause an unnecessary teardown.

`state.resource` is a borrowed alias to an existing state instance. Do not replace it manually. `types.resource` registration is declarative. `setResource` performs the actual storage. Similarly, event sending does not require prior `types.event` registration.

## Ownership and operations

A resource descriptor is a typed key. Its value is not cloned. `setResource` retains the passed instance, so an external reference and `getResource` point to the same object. Use an owned resource when the world is responsible for its lifecycle. The borrowed option is for a value owned elsewhere that the world must not release.

| Method               | Signature                                        | Contract                                                                        |
| -------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------- |
| `ecs.setResource`    | `setResource<T>(def, value, owned = true): void` | Stores the exact instance and runs lifecycle hooks for an ownership transition. |
| `ecs.getResource`    | `getResource<T>(def): T`                         | Returns the value or throws when absent.                                        |
| `ecs.tryGetResource` | `tryGetResource<T>(def): T \| undefined`         | Returns the value or `undefined`.                                               |
| `ecs.deleteResource` | `deleteResource<T>(def): boolean`                | Removes the key and releases an owned instance.                                 |

When a resource is replaced, the previous owned instance runs `onDelete`, then the new one runs `onAdd`. Setting the same instance again with the same ownership flag performs no teardown/reacquire. Changing the ownership mode for the same instance changes who is responsible for cleanup. `reset()` retains resources. `dispose()` releases owned resources and closes the world. A world-scoped service is usually created before initialize, explicitly installed, and removed when the application lifecycle ends.

[← Relations and graphs](11-relations-and-graphs.md) · [Contents](index.md) · [Events →](13-events.md)
