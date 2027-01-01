import { createWorld } from '@forge-ecs/core';
import { Position } from '@forge-ecs/movement';
import {
    CrowdBody,
    createCrowdProgressObserver,
    createCrowdResolver,
    registerCrowdTypes,
} from '../src/index.js';

const world = createWorld();

world.types.component(Position);
registerCrowdTypes(world);
world.initialize();

const agent = world
    .newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(CrowdBody, { radius: 0.2, personalClearance: 0, priority: 1 });
const blocker = world
    .newEntity()
    .set(Position, { x: 0.5, y: 0 })
    .set(CrowdBody, { radius: 0.2, personalClearance: 0, priority: 0 });
const crowd = createCrowdResolver(world, {
    cellSize: 1,
    maxBodyRadius: 0.2,
    maxPersonalClearance: 0,
});
const observer = createCrowdProgressObserver(world, { stuckAfterSeconds: 0.3 });

crowd.sync([agent, blocker]);
observer.observe(agent, 0);

let stuck = false;

for (let tick = 0; tick < 8; tick++) {
    const resolution = crowd.resolve(agent, {
        desiredMovement: { x: 0.2, y: 0 },
        maxLateralAdjustment: 0,
    });
    const position = agent.ref(Position);

    position.x += resolution.movement.x;
    position.y += resolution.movement.y;
    crowd.update(agent);
    const observation = observer.observe(agent, 0.1);

    if (observation) {
        console.info(
            `Agent has made no progress for ${observation.secondsWithoutProgress}s.`,
        );
        stuck = true;
        break;
    }
}

if (!stuck) {
    throw new Error('Expected the blocked agent to produce a stuck observation.');
}

// Recovery stays with the application. This example removes the obstruction, then resumes the same desired movement.
crowd.remove(blocker);
world.destroy(blocker);
const resolution = crowd.resolve(agent, {
    desiredMovement: { x: 0.2, y: 0 },
    maxLateralAdjustment: 0,
});
const position = agent.ref(Position);

position.x += resolution.movement.x;
position.y += resolution.movement.y;
crowd.update(agent);
observer.observe(agent, 0.1);

if (resolution.movement.x <= 0) {
    throw new Error('Expected movement to resume after the obstruction was removed.');
}

console.info('Caller-controlled crowd recovery example passed.');
observer.reset();
observer.remove(agent);
observer.clear();
observer.dispose();
crowd.dispose();
world.dispose();
