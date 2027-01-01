import { component, createWorld } from '@forge-ecs/core';
import { createGoap, defineGoapDomain } from '@forge-ecs/goap';

const Drone = component(() => {
    return { hasKit: false, reactorOnline: false };
});

const domain = defineGoapDomain({
    facts: ['hasKit', 'reactorOnline'],
    actions: [
        { id: 'getKit', cost: 1, effects: { hasKit: true } },
        {
            id: 'repairReactor',
            cost: 2,
            requires: { hasKit: true },
            effects: { reactorOnline: true },
        },
    ],
});

const world = createWorld();

world.types.component(Drone);

const controller = createGoap(world, domain, {
    readFacts(entity) {
        return domain.encode(entity.read(Drone));
    },
    start(step) {
        if (step.actionId === 'getKit') {
            step.entity.ref(Drone).hasKit = true;

            return 'succeeded';
        }

        return 'running';
    },
    update(step) {
        step.entity.ref(Drone).reactorOnline = true;

        return 'succeeded';
    },
});

world.initialize();

try {
    const drone = world.newEntity()
        .set(Drone, { hasKit: false, reactorOnline: false });

    controller.setGoal(drone, { id: 'reactor-online', facts: { reactorOnline: true } });
    world.update(0.1);
    world.update(0.1);
    world.update(0.1);

    if (
        controller.snapshot(drone)?.status !== 'succeeded' ||
        !drone.read(Drone).reactorOnline
    ) {
        throw new Error('The drone did not repair the reactor.');
    }

    console.log('The drone completed its GOAP plan over three ECS ticks.');
} finally {
    world.dispose();
}
