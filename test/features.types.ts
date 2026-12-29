import { event } from '../src/descriptors.js';
import { createFeature, SystemRegistry } from '../src/features.js';
import type { World } from '../src/world.js';

declare const world: World;
const systems = new SystemRegistry(world);
const damage = event<{ amount: number }>();

systems.addUpdate((dt, w) => {
    const elapsed: number = dt;
    const same: World = w;

    void elapsed;
    void same;
});
systems.addRateLimitedUpdate(10, (dt, w) => {
    w.sendEvent(damage, { amount: dt });
});
systems.addEventReceiver(damage, (value, w) => {
    const amount: number = value.amount;

    w.sendEvent(damage, { amount });
    // @ts-expect-error Payload fields remain checked inside inferred handlers.
    value.missing;
    // @ts-expect-error Inferred amount is numeric.
    const bad: string = value.amount;

    void bad;
});
// @ts-expect-error Handler cannot redefine descriptor payload.
systems.addEventReceiver(damage, (value: { amount: string }) => {
    // No additional action is required.
});
systems.addEventReceiver(damage, {
    // @ts-expect-error Object handlers are contravariant and cannot narrow the payload.
    handle: (value: { amount: 1 }) => {
        // No additional action is required.
    },
});
// @ts-expect-error dt is numeric, not a string.
systems.addUpdate((dt: string) => {
    // No additional action is required.
});
// @ts-expect-error Hz is numeric.
systems.addRateLimitedUpdate('10', () => {
    // No additional action is required.
});

const MovementFeature = createFeature({
    registerSystems(w) {
        w.systems.addUpdate((_dt, current) => {
            const typed: World = current;

            void typed;
        });
    },
});

world.features.add(MovementFeature);
world.features.add(MovementFeature);

const EmptyFeature = createFeature({});
const TypedFeature = createFeature({
    registerTypes(current) {
        const typed: World = current;

        void typed;
    },
});

world.addFeature(EmptyFeature)
    .addFeature(TypedFeature);
createFeature({
    // @ts-expect-error Unknown feature hook names are rejected.
    registerType() {
        throw new Error('Invalid feature hook name');
    },
});
