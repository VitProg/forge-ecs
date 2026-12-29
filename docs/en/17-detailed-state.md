# Detailed state changes

[Full guide](index.md) · API **0.5.0**

Use a detailed change batch when a collection needs addressable notifications instead of one general dirty event. Keep pending keys and indexes in `createContext()` so runtime buffers stay outside snapshot data.

The batch contract provides:

- `send(host)` sends typed domain events for the detached changes.
- `clear()` clears only the detached batch after successful delivery.
- `restore()` merges the detached changes back if dispatch fails.

When a batch is returned, it replaces the generic `changedEvent` for that dispatch. Return `undefined` to send the regular dirty mask. Capture runs only when the handle is dirty.

```ts
// doc-check: detailed-state
import { createWorld, event, state } from '@forge-ecs/core';
import type { DetailedChangeBatch } from '@forge-ecs/core';

const slotChanged = event<{ index: number }>();

const Store = state({
    stableId: 'game.storage.v1',
    sections: {
        Revision: 1,
    } as const,
    createData() {
        return {
            revision: 0,
        };
    },
    createContext() {
        return {
            pending: new Set<number>(),
        };
    },
    actions(context) {
        return {
            touch(index: number) {
                context.runtime.pending.add(index);
                context.set('revision', context.read().revision + 1, ['Revision']);
            },
        };
    },
    captureDetailedChanges(context): DetailedChangeBatch | undefined {
        if (context.runtime.pending.size === 0) {
            return undefined;
        }

        const captured = context.runtime.pending;

        context.runtime.pending = new Set<number>();

        return {
            send(host) {
                for (const index of captured) {
                    host.sendEvent(slotChanged, { index });
                }
            },
            clear() {
                captured.clear();
            },
            restore() {
                for (const index of captured) {
                    context.runtime.pending.add(index);
                }
            },
        };
    },
    onRestored(context) {
        context.runtime.pending.clear();
    },
});

const ecs = createWorld();
const store = ecs.state.register(Store);
const receiver = ecs.registerEventReceiver(slotChanged);

ecs.initialize();
store.actions.touch(3);
store.actions.touch(8);
ecs.state.dispatch();

const seen: number[] = [];

receiver.forEach((entry) => {
    seen.push(entry.value.index);
});

if (seen.join(',') !== '3,8' || store.read().revision !== 2) {
    throw new Error('Detailed batch');
}

ecs.dispose();
```

Do not make `send`, `clear`, or `restore` close over a property that is replaced during detachment. The sample captures one set and directs new writes to another. On a send error, masks and unfinished batches are restored. Some events may already have reached receivers, so retry can duplicate deliveries.

After snapshot load, the state handle and runtime context remain the same. The Data object is replaced, then `onRestored` can rebuild derived state and clear obsolete pending details. If detailed notifications replace the general event, arrange an explicit full refresh after loading when consumers need one.

## Detached batch lifecycle

`captureDetailedChanges()` runs after dirty bits are detached from the current frame. The implementation must synchronously separate the current addressable changes from writes that may happen during delivery. `CoreState` holds each batch until send and commit complete.

`clear()` runs only after successful sending and must clear the captured batch alone. `restore()` runs after an error and must merge captured changes into the live runtime buffer without dropping changes made after detachment. Deduplicate by key when repeated writes to one address should coalesce.

The batch fully replaces the regular `changedEvent` for that dispatch. Keep the protocol consistent for consumers, or add a separate full-refresh event. Runtime buffers are not serialized.

---

[← State](16-state.md) · [Contents](index.md) · [Snapshots and loading →](18-snapshots.md)
