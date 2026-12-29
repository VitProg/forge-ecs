import { all, component, createWorld, event } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});
const Ping = event<{ value: number }>();
const ecs = createWorld();

ecs.types.component(Position);
ecs.initialize();
const entity = ecs.newEntity()
    .ensure(Position);
let absentRejected = false;

try {
    entity.ref(
        component(() => {
            return { x: 1 };
        }),
    );
} catch {
    absentRejected = true;
}

let nestedReceiverRejected = false;
const receiver = ecs.registerEventReceiver(Ping);

ecs.sendEvent(Ping, { value: 1 });
receiver.forEach(() => {
    try {
        receiver.forEach(() => {
            return undefined;
        });
    } catch {
        nestedReceiverRejected = true;
    }
});
let stableMutationRejected = false;

try {
    ecs.query(all(Position))
        .forEachStable(() => {
            ecs.newEntity();
        });
} catch {
    stableMutationRejected = true;
}

if (
    !absentRejected ||
    !nestedReceiverRejected ||
    !stableMutationRejected ||
    !entity.isAlive
) {
    throw new Error('Expected safety boundaries were not enforced');
}

receiver.dispose();
ecs.dispose();
console.log('contracts: missing component, nested receiver and stable mutation errors');
