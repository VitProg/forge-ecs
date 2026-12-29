# Errors, ownership, and cleanup

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Full guide](index.md) · API **0.4.0**

The core model is synchronous. Exceptions propagate to the calling host. Query and stage guards are removed in `finally`. Changed gameplay values are not rolled back automatically.

During cleanup, an error from one resource should not prevent attempts to release the others. The library collects errors in an `AggregateError`. Do not recursively call the world's destroy, reset, load, or dispose methods from cleanup hooks. In `onDelete`, release only the handle owned by that record.

The order of `World.dispose` is systems → feature registry → state → reset entities/events → remaining resources → EventBus → release stores/caches. Account for this order when closing interdependent adapters. A repeated `dispose` does not release resources again.

Factories, clone callbacks, and codecs must not acquire native ownership in advance. If `onAdd` partially creates a resource and throws, `onDelete` is called for rollback. Make cleanup safe for partially initialized fields, but do not rely on another call after deletion has already completed.

## Responsibility boundary

| Situation                                         | ForgeECS behavior                                        | Application responsibility                                       |
| ------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------- |
| A query callback throws                           | Iteration stops and the guard is removed                 | Decide whether to continue the frame; prior value changes remain |
| `onAdd` throws after partial resource creation    | Cleanup is attempted for the failed record               | `onDelete` must handle partially initialized state               |
| One cleanup throws                                | Other cleanups are attempted and errors are aggregated   | Record the cause and do not blindly repeat the whole teardown    |
| A save/load is requested during a system callback | The call is rejected as unsafe                           | Defer it to an external point between stages                     |
| State dispatch does not finish                    | Unfinished changes are returned under the batch contract | A custom detailed batch must support restore                     |

## Cleanup continues after an error

```ts
// doc-check: core-cleanup-errors
import { createWorld, resource } from 'forge-ecs';

const closed: string[] = [];
const first = resource<{ label: string }>({
    onDelete(value) {
        closed.push(value.label);

        throw new Error('First resource cleanup failed');
    },
});
const second = resource<{ label: string }>({
    onDelete(value) {
        closed.push(value.label);
    },
});
const ecs = createWorld();

ecs.setResource(first, { label: 'first' });
ecs.setResource(second, { label: 'second' });
ecs.initialize();

let failed = false;

try {
    ecs.dispose();
} catch (error) {
    if (!(error instanceof AggregateError)) {
        throw error;
    }

    failed = true;
}

if (!failed || closed.join(',') !== 'first,second') {
    throw new Error('Cleanup of the remaining resources must continue');
}

ecs.dispose();

if (closed.length !== 2) {
    throw new Error('Resources must not be released twice');
}
```

The example intentionally simulates a cleanup failure. A repeated `dispose` is safe, but it does not retry the failed external action. If an adapter needs to retry a network close or disk write, that is a separate host policy.

## Safe point

Keep `save`, `load`, `reset`, and `dispose` outside queries, lifecycle hooks, receiver reads, and system execution. A convenient host finishes `ecs.update`, handles a save request, and only then begins the next stage. To communicate intent, use an event or application flag instead of nesting `load` inside a collision handler.

---

[← Snapshots and loading](18-snapshots.md) · [Contents](index.md) · [Storage and memory](20-storage-and-performance.md)
