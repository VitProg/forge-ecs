import { component, event } from '../src/descriptors.js';
import { EventBus } from '../src/events.js';
import type { EventReceiver } from '../src/events.js';

const damage = event<{ amount: number; target: number }>();
const bus = new EventBus();
const reading: boolean = bus.isReading;

void reading;
// @ts-expect-error read lifecycle is managed internally, not by consumers
bus.isReading = true;
bus.sendEvent(damage, { amount: 10, target: 1 });

const receiver: EventReceiver<{ amount: number; target: number }> =
    bus.registerEventReceiver(damage);

receiver.forEach((event) => {
    const amount: number = event.value.amount;

    void amount;
    // @ts-expect-error payload fields are inferred from the event descriptor
    const wrong: string = event.value.amount;

    // @ts-expect-error no unknown fields are exposed
    event.value.absent;
    // @ts-expect-error the event envelope cannot be replaced
    event.value = { amount: 0, target: 0 };
    void wrong;
});
// @ts-expect-error wrong payload type cannot widen the descriptor generic
bus.sendEvent(damage, { amount: '10', target: 1 });
// @ts-expect-error missing required payload field
bus.sendEvent(damage, { amount: 10 });
// @ts-expect-error excess payload property
bus.sendEvent(damage, { amount: 10, target: 1, missing: true });
bus.registerEventReceiver(
    // @ts-expect-error descriptor kind is checked
    component(() => {
        return { amount: 0 };
    }),
);
// @ts-expect-error descriptors are tokens, not arbitrary strings
bus.sendEvent('Damage', { amount: 10, target: 1 });
// @ts-expect-error receiver callback keeps numeric payload fields
receiver.forEach((event: { value: { amount: string; target: number } }) => {
    // Дополнительных действий не требуется.
});
bus.deleteEventReceiver(receiver);
