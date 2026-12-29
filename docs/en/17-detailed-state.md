# Detailed state changes

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Full guide](index.md) · API **0.4.0**

A single dirty flag is not enough for stores and large collections. Override the protected `captureDetailedChanges(): DetailedChangeBatch | undefined`. A batch provides:

- `send(host)` — sends addressable domain events.
- `clear()` — clears only the detached pending changes.
- `restore()` — merges detached changes back after an error.

When a batch is returned, it **replaces** the generic `changedEvent` for that dispatch. If the result is `undefined`, the regular `changedEvent` is sent. The state must have dirty bits set for capture to run.

```ts
// doc-check: detailed-state
import { createWorld, event, state, StateBase } from 'forge-ecs';
import type { DetailedChangeBatch } from 'forge-ecs';

const slotChanged = event<{ index: number }>();

class StorageState extends StateBase<1, { revision: number }> {
    private pending = new Set<number>();

    constructor() {
        super({ revision: 0 }, 1);
    }

    touch(index: number): void {
        this.pending.add(index);
        this.mutable().revision++;
        this.markChanged(1);
    }

    protected override captureDetailedChanges(): DetailedChangeBatch | undefined {
        if (this.pending.size === 0) {
            return undefined;
        }

        const batch = this.pending;

        this.pending = new Set<number>();

        // New writes already go to a separate set.
        return {
            send: (host) => {
                for (const index of batch) {
                    host.sendEvent(slotChanged, { index });
                }
            },
            clear: () => {
                batch.clear();
            },
            restore: () => {
                for (const index of batch) {
                    this.pending.add(index);
                }

                batch.clear();
            },
        };
    }
}

const storageState = state(() => {
    return new StorageState();
});
const ecs = createWorld();
const storage = ecs.state.register(storageState);
const receiver = ecs.registerEventReceiver(slotChanged);

ecs.initialize();
storage.touch(3);
storage.touch(3);
storage.touch(8);
ecs.state.dispatch();

const seen: number[] = [];

receiver.forEach((event) => {
    seen.push(event.value.index);
});

if (seen.join(',') !== '3,8') {
    throw Error('Detailed batch');
}

ecs.dispose();
```

Do not make `send` or `clear` close over the current `this.pending` set. Otherwise, `clear` could destroy changes accumulated after detachment. On a dispatch error, masks and unfinished batches are restored. Part of the event stream may already have reached receivers, so exactly-once delivery is not guaranteed.

After loading, `onRestored()` can rebuild derived caches and create a full-refresh detailed batch. Old pending detailed changes are cleared, while the state instance is preserved. If detailed notifications replace the generic `changedEvent`, plan a full UI notification after restore instead of sending only the individually changed slots.

## Detached batch lifecycle

`captureDetailedChanges()` is called only when the dirty mask is nonzero. Its implementation must synchronously detach addressable changes from the container where subsequent setters will add new changes. After detachment, CoreState keeps the batch until sending and commit finish. `send(host)` can send any number of typed events through StateHost, but an exception means receivers may already have observed some messages.

`clear()` is called only after a successful send and must destroy data from that detached batch only. `restore()` is used after a dispatch error to merge detached data back into the still-current state. Both actions can be part of a rollback with new changes already present, so do not clear or replace the shared current set. Provide deduplication by key if multiple changes to one address should be coalesced within a batch.

A returned detailed batch fully replaces the regular `changedEvent` for that dispatch. If `captureDetailedChanges()` returns `undefined`, CoreState sends the standard dirty mask. This allows choosing between general invalidation and an addressable stream, but consumers must know which protocol is in use. For UI that needs to reread the whole state, add a separate full event or dirty section and explicitly support refresh after load.

When restoring a snapshot, previously detached pending changes are cleared, then `onRestored()` is called. If the hook marks the state dirty and creates a full-refresh batch, it will be sent at the next dispatch barrier. Do not send a UI refresh before all game-derived caches have been restored.

---

[← State](16-state.md) · [Contents](index.md) · [Snapshots and loading →](18-snapshots.md)
