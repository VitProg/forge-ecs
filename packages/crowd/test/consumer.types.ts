import type { Entity, World } from '@forge-ecs/core';
import { Position } from '@forge-ecs/movement';
import {
    CrowdBody,
    createCrowdResolver,
    createStableSlotAllocator,
    registerCrowdTypes,
} from '@forge-ecs/crowd';

declare const world: World;
declare const entity: Entity;

world.types.component(Position);
registerCrowdTypes(world);
const crowd = createCrowdResolver(world, {
    cellSize: 1,
    maxBodyRadius: 0.5,
    maxPersonalClearance: 0.3,
});
const result = crowd.resolve(entity, {
    desiredMovement: { x: 0.1, y: 0 },
    maxLateralAdjustment: 0.1,
});

entity.set(CrowdBody, { radius: 0.2, personalClearance: 0.08, priority: 1 });
const slots = createStableSlotAllocator(world);

slots.acquire('goal', entity);

void result;
