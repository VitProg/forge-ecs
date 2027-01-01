import { createWorld } from '@forge-ecs/core';
import { Position } from '@forge-ecs/movement';
import {
    CrowdBody,
    createCrowdResolver,
    orderByCrowdPriority,
    registerCrowdTypes,
} from '@forge-ecs/crowd';

const world = createWorld();

world.types.component(Position);
registerCrowdTypes(world);
world.initialize();

const left = world
    .newEntity()
    .set(Position, { x: -0.5, y: 0 })
    .set(CrowdBody, { radius: 0.2, personalClearance: 0.08, priority: 2 });
const right = world
    .newEntity()
    .set(Position, { x: 0.5, y: 0 })
    .set(CrowdBody, { radius: 0.2, personalClearance: 0.08, priority: 1 });

const crowd = createCrowdResolver(world, {
    cellSize: 1,
    maxBodyRadius: 0.5,
    maxPersonalClearance: 0.3,
});
const agents = orderByCrowdPriority([right, left]);

crowd.sync(agents);

for (const agent of agents) {
    const direction = agent === left ? 1 : -1;
    const resolution = crowd.resolve(agent, {
        desiredMovement: { x: direction * 0.12, y: 0 },
        maxLateralAdjustment: 0.12,
        corridor: {
            origin: { x: -2, y: 0 },
            tangent: { x: 1, y: 0 },
            halfWidth: 0.65,
            maxLateralAdjustment: 0.12,
        },
    });

    // Apply the path-approved delta, then publish the new point before resolving the next agent.
    const position = agent.ref(Position);

    position.x += resolution.movement.x;
    position.y += resolution.movement.y;
    crowd.update(agent);
}

const gap = Math.hypot(
    right.read(Position).x - left.read(Position).x,
    right.read(Position).y - left.read(Position).y,
);

if (gap < 0.48 - 1e-5) {
    throw new Error('Crowd resolver allowed body overlap.');
}

console.info('Crowd separation example passed.');
crowd.dispose();
world.dispose();
