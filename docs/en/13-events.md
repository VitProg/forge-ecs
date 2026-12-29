# Events

[Full guide](index.md) · API **0.4.0**

Events carry occurrences from one part of an application to its consumers, such as damage, a completed action, or a request for UI feedback. Use them when several independent receivers need to react without coupling the sender to each receiver. State is better for values that remain current.

```ts
// doc-check: events
import { createWorld, event } from '@forge-ecs/core';

const damage = event<{ amount: number }>();
const ecs = createWorld();

ecs.initialize();

const gameplay = ecs.registerEventReceiver(damage);
const ui = ecs.registerEventReceiver(damage);

ecs.sendEvent(damage, { amount: 10 });

let total = 0;

gameplay.forEach((event) => {
    total += event.value.amount;
});
ui.forEach((event) => {
    total += event.value.amount;
});

if (total !== 20) {
    throw Error('Independent receivers');
}

gameplay.dispose();
ecs.deleteEventReceiver(ui);
ecs.dispose();
```

Each receiver has an independent cursor. Reading from one does not consume events for another. A new receiver sees only events sent after registration. When there are no receivers, messages do not accumulate. Old records are released after every interested receiver has read them. A slow or forgotten receiver holds the queue.

`EventRecord<T>` has a readonly `value` property, but its payload is not deeply frozen. Without `clone`, the payload is borrowed. Mutating the original object after `send` affects its contents. With `clone`, one copy is made during `send`, not one copy per receiver. Do not mutate a shared payload in a handler.

## Read boundaries and errors

`forEach` captures the upper read boundary. An event sent by a handler is not included in that receiver's pass already in progress. Another receiver starting later may read it in its own pass. This is not a shared barrier that delays everything to the next frame.

The current record is marked consumed before the callback. If a handler throws, that receiver does not receive the record again. The unread tail remains. Recursive reads of the same receiver are forbidden. Disposing a receiver from its callback stops its pass.

`ecs.events.clear()` empties queues, retains subscriptions, and resets cursors. It cancels an active old batch. `dispose` invalidates receivers. EventBus diagnostics include `bufferedEventCount`, `receiverCount`, `isReading`, and `isDisposed`. A receiver exposes `isDisposed`.

A standalone `new EventBus()` is exported for separate use. Its `registerEventReceiver`/`sendEvent`/`deleteEventReceiver`/`clear`/`dispose` methods are analogous to the world facade. Do not pass a receiver to another EventBus.

## API contract and common uses

- `event<T>(options?)` creates a channel descriptor. A descriptor is a runtime identity key. A sender and receiver must import the same descriptor object instead of each calling `event<T>()`.
- `ecs.registerEventReceiver(def)` returns a separate `EventReceiver<T>`. Its `forEach(callback)` passes an `EventRecord<T>` with `value`. `dispose()` releases only this cursor. `ecs.deleteEventReceiver(receiver)` also checks that the receiver belongs to this bus.
- `ecs.sendEvent(def, value)` appends a record only when at least one receiver exists. Events are not a log for future subscribers and do not invoke a handler synchronously.
- `ecs.events.clear()` cancels the queued records and leaves receivers active. `ecs.dispose()` closes the bus and invalidates every receiver.

An event works for a one-time command or notification between subsystems whose receivers may appear independently. If a value must survive without subscribers, store it in a component, resource, or state. If the sender needs the handling result, events do not provide a response channel. Call a service directly instead.

Do not send one mutable payload to multiple owners and then mutate it after `sendEvent`. A descriptor can define `clone`, but that is one copy per send and is shared by all receivers. When a callback throws, its current record has already been consumed. Handlers with side effects should be prepared for partial execution.

When reading, a receiver captures the current revision and end of the queue. New records do not enter the current pass. `clear()` changes the revision and stops it. A receiver cannot read itself recursively. Different receivers are independent. Their synchronization follows their call sites, not a shared frame.

## Two independent consumers of one descriptor

```ts
// doc-check: arch-independent-event-receivers
import { createWorld, event } from '@forge-ecs/core';

const notice = event<{ text: string }>();
const ecs = createWorld();

ecs.initialize();

const auditReceiver = ecs.registerEventReceiver(notice);
const screenReceiver = ecs.registerEventReceiver(notice);
const audit: string[] = [];
let screenText = '';

ecs.sendEvent(notice, { text: 'ready' });

auditReceiver.forEach((record) => {
    audit.push(record.value.text);
});

screenReceiver.forEach((record) => {
    screenText = record.value.text;
});

if (audit.join(',') !== 'ready' || screenText !== 'ready') {
    throw Error('Receivers must keep independent cursors');
}

auditReceiver.dispose();
screenReceiver.dispose();
ecs.dispose();
```

Both passes receive the record even though the first receiver has already read it. A late subscription starts at the current end of its channel and sees only later sends. Explicitly release a receiver when its owner finishes. Otherwise its cursor retains an unread prefix.

---

[← Resources and dependencies](12-resources.md) · [Contents](index.md) · [Systems and stages →](14-systems.md)
