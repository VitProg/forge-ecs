import assert from 'node:assert/strict';
import test from 'node:test';
import { all, createWorld } from '@forge-ecs/core';
import { Position } from '@forge-ecs/movement';
import {
    CrowdBody,
    createCrowdResolver,
    createStableSlotAllocator,
    orderByCrowdPriority,
    registerCrowdTypes,
    stableSlotPosition,
} from '../dist/src/index.js';

function createHarness(options = {}) {
    const world = createWorld();

    world.types.component(Position)
        .component(CrowdBody);
    world.initialize();
    const crowd = createCrowdResolver(world, {
        cellSize: 1,
        maxBodyRadius: 0.5,
        maxPersonalClearance: 0.3,
        ...options,
    });

    return { world, crowd };
}

function createAgent(world, x, y, { radius = 0.2, clearance = 0.08, priority = 0 } = {}) {
    return (
        world
            .newEntity()
            .set(Position, { x, y })
            .set(CrowdBody, { radius, personalClearance: clearance, priority })
    );
}

function applyResolution(crowd, entity, resolution) {
    const position = entity.ref(Position);

    position.x += resolution.movement.x;
    position.y += resolution.movement.y;
    crowd.update(entity);
}

function request(x, y, maxLateralAdjustment = 0.1) {
    return {
        desiredMovement: { x, y },
        maxLateralAdjustment,
    };
}

test('ordered opposing movement uses the latest indexed position for each decision', () => {
    const harness = createHarness();
    const { world, crowd } = harness;
    const left = createAgent(world, -0.5, 0, { priority: 2 });
    const right = createAgent(world, 0.5, 0, { priority: 1 });
    const ordered = orderByCrowdPriority([right, left]);

    crowd.sync(ordered);

    for (const entity of ordered) {
        const direction = entity === left ? 1 : -1;
        const resolution = crowd.resolve(entity, request(direction * 0.12, 0, 0.12));

        applyResolution(crowd, entity, resolution);
    }

    const leftPosition = left.read(Position);
    const rightPosition = right.read(Position);
    const distance = Math.hypot(
        rightPosition.x - leftPosition.x,
        rightPosition.y - leftPosition.y,
    );

    assert.ok(distance >= 0.48 - 1e-5);
    assert.ok(Math.abs(leftPosition.y) <= 0.12001);
    assert.equal(ordered[0], left);

    crowd.dispose();
    world.dispose();
});

test('agents with a shared target keep a body-sized gap and deterministic side choice', () => {
    const solve = () => {
        const harness = createHarness();
        const { world, crowd } = harness;
        const first = createAgent(world, -0.55, 0);
        const second = createAgent(world, 0.55, 0);

        crowd.sync([first, second]);

        const firstResult = crowd.resolve(first, request(0.1, 0, 0.1));

        applyResolution(crowd, first, firstResult);
        const secondResult = crowd.resolve(second, request(-0.1, 0, 0.1));

        applyResolution(crowd, second, secondResult);
        const result = {
            first: { x: first.read(Position).x, y: first.read(Position).y },
            second: { x: second.read(Position).x, y: second.read(Position).y },
            firstReason: firstResult.blockedReason,
            secondReason: secondResult.blockedReason,
        };

        crowd.dispose();
        world.dispose();

        return result;
    };

    const first = solve();

    assert.deepEqual(solve(), first);
    assert.ok(
        Math.hypot(first.second.x - first.first.x, first.second.y - first.first.y) >=
            0.48 - 1e-5,
    );
    assert.ok(first.firstReason === 'none' || first.firstReason === 'neighbor');
});

test('resolver keeps its chosen passing side through small symmetric position perturbations', () => {
    const harness = createHarness();
    const { world, crowd } = harness;
    const mover = createAgent(world, 0, 0);
    const obstacle = createAgent(world, 0.14, -0.008);

    crowd.sync([mover, obstacle]);

    const first = crowd.resolve(mover, request(0.25, 0, 0.13));

    assert.equal(first.blockedReason, 'none');
    assert.ok(first.movement.y > 0);

    obstacle.ref(Position).y = 0.008;
    crowd.update(obstacle);
    const perturbed = crowd.resolve(mover, request(0.25, 0, 0.13));

    assert.equal(perturbed.blockedReason, 'none');
    assert.ok(perturbed.movement.y > 0);

    crowd.clear();
    crowd.sync([mover, obstacle]);
    const afterClear = crowd.resolve(mover, request(0.25, 0, 0.13));

    assert.equal(afterClear.blockedReason, 'none');
    assert.ok(afterClear.movement.y < 0);

    world.reset();
    const replacementMover = createAgent(world, 0, 0);
    const replacementObstacle = createAgent(world, 0.14, -0.008);

    crowd.update(replacementMover);
    crowd.update(replacementObstacle);
    const afterReset = crowd.resolve(replacementMover, request(0.25, 0, 0.13));

    assert.equal(afterReset.blockedReason, 'none');
    assert.ok(afterReset.movement.y > 0);

    crowd.dispose();
    world.dispose();
});

test('corridor recovery is bounded and zero desired movement stays zero', () => {
    const harness = createHarness();
    const { world, crowd } = harness;
    const agent = createAgent(world, 0, 0.36);
    const boundaryAgent = createAgent(world, 2, 0.3);

    crowd.sync([agent, boundaryAgent]);
    const result = crowd.resolve(agent, {
        ...request(0.1, 0, 0.2),
        corridor: {
            origin: { x: 0, y: 0 },
            tangent: { x: 1, y: 0 },
            halfWidth: 0.5,
            maxLateralAdjustment: 0.2,
        },
    });

    assert.equal(result.blockedReason, 'none');
    assert.ok(Math.abs(result.movement.y) <= 0.20001);
    assert.ok(
        Math.abs(agent.read(Position).y + result.movement.y) <
            Math.abs(agent.read(Position).y),
    );

    const boundaryResult = crowd.resolve(boundaryAgent, {
        ...request(0.1, 0, 0.2),
        corridor: {
            origin: { x: 0, y: 0 },
            tangent: { x: 1, y: 0 },
            halfWidth: 0.5,
            maxLateralAdjustment: 0.2,
        },
    });

    assert.equal(boundaryResult.blockedReason, 'none');

    const idle = crowd.resolve(agent, request(0, 0));

    assert.deepEqual(idle.movement, { x: 0, y: 0 });
    assert.equal(idle.blockedReason, 'zero-movement');
    crowd.dispose();
    world.dispose();
});

test('lateral avoidance never increases the requested movement length', () => {
    const harness = createHarness();
    const { world, crowd } = harness;
    const agent = createAgent(world, 0, 0);

    crowd.sync([agent]);

    const result = crowd.resolve(agent, request(0.1, 0, 1));

    assert.ok(Math.hypot(result.movement.x, result.movement.y) <= 0.100001);
    crowd.dispose();
    world.dispose();
});

test('swept movement does not tunnel through a neighbor and overlapping agents may separate', () => {
    const harness = createHarness();
    const { world, crowd } = harness;
    const mover = createAgent(world, 0, 0, { clearance: 0 });
    const obstacle = createAgent(world, 0.5, 0, { clearance: 0 });

    crowd.sync([mover, obstacle]);

    const crossing = crowd.resolve(mover, request(1, 0, 0));

    assert.equal(crossing.blockedReason, 'neighbor');
    assert.deepEqual(crossing.movement, { x: 0, y: 0 });

    const overlappingHarness = createHarness();
    const overlappingMover = createAgent(overlappingHarness.world, 0, 0, {
        clearance: 0,
    });
    const overlappingNeighbor = createAgent(overlappingHarness.world, 0.3, 0, {
        clearance: 0,
    });

    // sync from both live entities so the existing overlap can gradually recover.
    overlappingHarness.crowd.sync([overlappingMover, overlappingNeighbor]);
    const recovery = overlappingHarness.crowd.resolve(
        overlappingMover,
        request(-0.1, 0, 0),
    );

    assert.equal(recovery.blockedReason, 'none');
    assert.ok(recovery.movement.x < 0);

    crowd.dispose();
    world.dispose();
    overlappingHarness.crowd.dispose();
    overlappingHarness.world.dispose();
});

test('world-bound operations reject foreign entities and prune stale slot owners', () => {
    const first = createHarness();
    const second = createHarness();
    const resident = createAgent(first.world, 1, 1);
    const foreign = createAgent(second.world, 1, 1);

    first.crowd.sync([resident]);

    assert.throws(() => {
        return first.crowd.update(foreign);
    }, /stale or foreign/);
    const slots = createStableSlotAllocator(first.world);

    assert.equal(slots.acquire('goal', resident), 0);
    assert.throws(() => {
        return slots.acquire('goal', foreign);
    }, /bound world/);
    first.world.destroy(resident);
    assert.equal(slots.pruneStale(), 1);
    assert.equal(slots.getSlot('goal', resident), undefined);

    first.crowd.dispose();
    second.crowd.dispose();
    first.world.dispose();
    second.world.dispose();
});

test('stable slots reuse releases and slot positions respect bounds', () => {
    const world = createWorld();

    world.types.component(Position);
    registerCrowdTypes(world);
    world.initialize();
    const first = createAgent(world, 0, 0);
    const second = createAgent(world, 1, 0);
    const slots = createStableSlotAllocator(world);

    assert.equal(slots.acquire('waiting', first), 0);
    assert.equal(slots.acquire('waiting', second), 1);
    assert.equal(slots.release('waiting', first), true);
    assert.equal(slots.acquire('waiting', second), 1);
    assert.equal(slots.acquire('waiting', first), 0);
    assert.deepEqual(stableSlotPosition({ x: 4, y: 3 }, { x: 1, y: 0 }, 1, 0.5), {
        x: 3.5,
        y: 3,
    });
    assert.equal(
        stableSlotPosition({ x: 4, y: 3 }, { x: 1, y: 0 }, 2, 0.5, 0.9),
        undefined,
    );

    world.dispose();
});

test('CrowdBody values survive save/load while derived resolver state is rebuilt', () => {
    const world = createWorld();

    world.types.component(Position);
    registerCrowdTypes(world);
    world.initialize();
    const agent = createAgent(world, 3.25, -2, {
        radius: 0.3,
        clearance: 0.12,
        priority: 2,
    });
    const snapshot = JSON.parse(world.save());

    assert.ok(
        snapshot.entities[0].values.some((entry) => {
            return entry.type === '@forge-ecs/crowd/body@1';
        }),
    );

    world.load(JSON.stringify(snapshot));
    const restored = world.query(all(Position, CrowdBody))
        .first();

    assert.ok(restored);
    assert.deepEqual(restored.read(Position), { x: 3.25, y: -2 });
    const restoredBody = restored.read(CrowdBody);

    assert.ok(Math.abs(restoredBody.radius - 0.3) < 1e-6);
    assert.ok(Math.abs(restoredBody.personalClearance - 0.12) < 1e-6);
    assert.equal(restoredBody.priority, 2);
    world.dispose();
});

test('configured body bounds use the same F32 precision as the stored component', () => {
    const { world, crowd } = createHarness({
        maxBodyRadius: 0.2,
        maxPersonalClearance: 0.3,
    });
    const actor = createAgent(world, 0, 0, { radius: 0.2, clearance: 0.3 });

    assert.doesNotThrow(() => {
        crowd.sync([actor]);
    });
    actor.ref(CrowdBody).radius = 0.21;

    assert.throws(() => {
        crowd.update(actor);
    }, /exceeds maxBodyRadius/);
    crowd.dispose();
    world.dispose();
});
