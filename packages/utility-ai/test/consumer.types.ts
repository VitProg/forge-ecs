import { createWorld } from '@forge-ecs/core';
import type { Entity, World } from '@forge-ecs/core';
import type { UtilityContext } from '@forge-ecs/utility-ai';
import {
    createUtilityAI,
    defineUtilityAction,
    defineUtilityChannel,
    defineUtilityDomain,
} from '@forge-ecs/utility-ai';

const ecs = createWorld();
const advance = defineUtilityAction({
    name: 'Advance',
    createState: () => {
        return { elapsed: 0 };
    },
    score: ({ entity, world, dtSeconds, nowSeconds }) => {
        const checkedEntity: Entity = entity;
        const checkedWorld: World = world;
        const checkedSeconds: number = dtSeconds + nowSeconds;

        return checkedEntity.isAlive && checkedWorld === ecs ? checkedSeconds : 0;
    },
    update(context, state) {
        const elapsed: number = state.elapsed;

        state.elapsed = elapsed + context.dtSeconds;
    },
});

const idle = defineUtilityAction({
    score: () => {
        return 0;
    },
});
const movement = defineUtilityChannel({
    actions: [advance, idle],
    thinkIntervalSeconds: 0.1,
    switchThreshold: 0.25,
});
const combat = defineUtilityChannel({
    actions: [idle],
});
const domain = defineUtilityDomain({
    channels: [movement, combat],
});
const controller = createUtilityAI(ecs, domain);
const entity = ecs.newEntity();

controller.add(entity);
controller.request(entity, movement);
controller.pause(entity, combat);
controller.resume(entity, combat);
controller.getSnapshot(entity)?.channels[0]?.active?.action === advance;
controller.remove(entity);
controller.dispose();

const narrowScore = (context: UtilityContext & { required: number }) => {
    return context.required;
};

// @ts-expect-error Score callbacks cannot require fields missing from UtilityContext.
defineUtilityAction({ score: narrowScore });

// @ts-expect-error Stateful public types require a matching state factory.
defineUtilityAction<{ required: number }>({
    score: () => {
        return 1;
    },
    update: (_context, state) => {
        state.required += 1;
    },
});

const outsider = defineUtilityChannel({
    actions: [idle],
});

controller.request(entity, outsider);
