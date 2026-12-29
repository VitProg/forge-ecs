import { component, createWorld } from '@forge-ecs/core';
import {
    createUtilityAI,
    defineUtilityAction,
    defineUtilityChannel,
    defineUtilityDomain,
    type UtilityChannel,
} from '@forge-ecs/utility-ai';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Sensor = component(() => {
    return { visible: false, distance: Number.POSITIVE_INFINITY };
});
const Energy = component(() => {
    return { value: 1 };
});

const Patrol = defineUtilityAction({
    name: 'Patrol',
    createState: () => {
        return { elapsed: 0 };
    },
    score: ({ entity }) => {
        return entity.read(Sensor).visible ? 0 : 1;
    },
    update({ entity, dtSeconds }, state) {
        state.elapsed += dtSeconds;
        entity.ref(Position).x += dtSeconds * 0.5;
    },
});

const ApproachThreat = defineUtilityAction({
    name: 'ApproachThreat',
    createState: () => {
        return { elapsed: 0 };
    },
    score: ({ entity }) => {
        const sensor = entity.read(Sensor);

        return sensor.visible ? 10 - sensor.distance * 0.25 : -1;
    },
    update({ entity, dtSeconds }, state) {
        state.elapsed += dtSeconds;
        entity.ref(Position).x += dtSeconds;
    },
});

const HoldFire = defineUtilityAction({
    name: 'HoldFire',
    score: ({ entity }) => {
        return entity.read(Sensor).visible ? -1 : 0;
    },
});

const FirePulse = defineUtilityAction({
    name: 'FirePulse',
    score: ({ entity }) => {
        const sensor = entity.read(Sensor);

        return sensor.visible && sensor.distance <= 4 ? 12 : -1;
    },
    minActiveSeconds: 0.2,
    cooldownSeconds: 0.5,
    update({ entity, dtSeconds }) {
        entity.ref(Energy).value = Math.max(
            0,
            entity.read(Energy).value - dtSeconds * 0.1,
        );
    },
});

const Movement = defineUtilityChannel({
    name: 'Movement',
    actions: [Patrol, ApproachThreat],
    thinkIntervalSeconds: 0.25,
    switchThreshold: 0.15,
});

const Combat = defineUtilityChannel({
    name: 'Combat',
    actions: [HoldFire, FirePulse],
    thinkIntervalSeconds: 0.1,
});

const EnemyDroneAI = defineUtilityDomain({
    name: 'EnemyDroneAI',
    channels: [Movement, Combat],
});

const world = createWorld();

world.types.component(Position)
    .component(Sensor)
    .component(Energy);
const controller = createUtilityAI(world, EnemyDroneAI, 50);

world.initialize();

const drone = world.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(Sensor, { visible: false, distance: Number.POSITIVE_INFINITY })
    .set(Energy, { value: 1 });

controller.add(drone);

function selectedActionName(channel: UtilityChannel) {
    return (
        controller.getSnapshot(drone)?.channels.find((entry) => {
            return entry.channel === channel;
        })?.active?.action.name ?? 'NoAction'
    );
}

function printChoices(label: string) {
    const snapshot = controller.getSnapshot(drone);

    console.log(label);

    for (const choice of snapshot?.channels ?? []) {
        const action = choice.active?.action.name ?? 'NoAction';

        console.log(
            `  ${choice.channel.name ?? 'Channel'}: ${action} (utility ${choice.score.toFixed(2)})`,
        );
    }
}

world.update(0.1);

if (
    selectedActionName(Movement) !== Patrol.name ||
    selectedActionName(Combat) !== HoldFire.name
) {
    throw new Error('The drone did not choose its patrol and hold-fire actions.');
}

printChoices('No contact:');

drone.ref(Sensor).visible = true;
drone.ref(Sensor).distance = 3;
controller.request(drone, Movement);
controller.request(drone, Combat);
world.update(0.1);

if (
    selectedActionName(Movement) !== ApproachThreat.name ||
    selectedActionName(Combat) !== FirePulse.name
) {
    throw new Error('The drone did not react to the visible target.');
}

printChoices('Target visible:');

controller.remove(drone);
world.dispose();
console.log('utility-ai: parallel movement/combat choices and lifecycle cleanup');
