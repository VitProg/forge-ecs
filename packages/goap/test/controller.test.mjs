import assert from 'node:assert/strict';
import { test } from 'node:test';
import { component, createWorld } from '@forge-ecs/core';
import { createGoap, defineGoapDomain } from '@forge-ecs/goap';

const Facts = component(
    () => {
        return { kit: false, fixed: false, blocked: false };
    },
    { stableId: 'drone.facts' },
);

const domain = defineGoapDomain({
    facts: ['kit', 'fixed', 'blocked'],
    actions: [
        { id: 'tool', cost: 1, effects: { kit: true } },
        {
            id: 'repair',
            cost: 1,
            requires: { kit: true, blocked: false },
            effects: { fixed: true },
        },
        {
            id: 'detour',
            cost: 2,
            requires: { kit: true, blocked: true },
            effects: { fixed: true },
        },
    ],
});
const repairGoal = { id: 'repair', facts: { fixed: true } };

function setup(t, overrides = {}) {
    const world = createWorld();

    world.types.component(Facts);

    const started = [];
    const canceled = [];
    const goap = createGoap(world, domain, {
        readFacts(entity) {
            return domain.encode(entity.read(Facts));
        },
        start(step) {
            started.push(step);

            return 'running';
        },
        cancel(step, reason) {
            canceled.push([step, reason]);
        },
        ...overrides,
    });

    world.initialize();
    t.after(() => {
        world.dispose();
    });

    function add(changes) {
        return (
            world.newEntity()
                .set(Facts, { ...Facts.create(), ...changes })
        );
    }

    return { world, goap, started, canceled, add };
}

test('advances steps across ticks and confirms their effects from the world', (t) => {
    const { world, goap, add, started } = setup(t, {
        update(step, dt) {
            assert.equal(dt, 0.1);
            assert.equal(step.actionId, 'repair');
            step.entity.ref(Facts).fixed = true;

            return 'succeeded';
        },
    });
    const drone = add();

    goap.setGoal(drone, repairGoal);
    world.update(0.1);
    const tool = goap.snapshot(drone).currentStep;

    assert.equal(tool.actionId, 'tool');
    assert.equal(drone.read(Facts).kit, false);
    assert(Object.isFrozen(goap.snapshot(drone)));
    assert(Object.isFrozen(goap.snapshot(drone).plan.steps));
    drone.ref(Facts).kit = true;
    assert.equal(goap.reportStep(tool, 'succeeded'), true);
    assert.equal(goap.reportStep(tool, 'failed'), false);
    world.update(0.1);
    assert.equal(goap.snapshot(drone).stepIndex, 1);
    assert.equal(started.length, 1);
    world.update(0.1);
    assert.equal(started[1].actionId, 'repair');
    assert.equal(drone.read(Facts).fixed, false);
    world.update(0.1);
    assert.equal(goap.snapshot(drone).status, 'succeeded');
    assert.equal(drone.read(Facts).fixed, true);
});

test('replans after a failed result and after an unconfirmed success', (t) => {
    const { world, goap, add, started, canceled } = setup(t);
    const drone = add();

    goap.setGoal(drone, repairGoal);
    world.update(1);
    assert.equal(goap.reportStep(started[0], 'failed'), true);
    world.update(1);
    assert.deepEqual(canceled[0], [started[0], 'step-failed']);
    assert.equal(goap.snapshot(drone).lastFailure, 'failed');
    world.update(1);
    assert.equal(goap.reportStep(started[1], 'succeeded'), true);
    world.update(1);
    assert.deepEqual(canceled[1], [started[1], 'conditions-changed']);
    assert.equal(goap.snapshot(drone).status, 'planning');
    assert.equal(drone.read(Facts).kit, false);
    assert.equal(goap.reportStep(started[0], 'succeeded'), false);
});

test('changing a goal and requesting a replan cancel distinct execution tickets', (t) => {
    const { world, goap, add, started, canceled } = setup(t);
    const drone = add();

    goap.setGoal(drone, repairGoal);
    world.update(1);
    goap.setGoal(drone, { id: 'stock', facts: { kit: true } });
    assert.deepEqual(canceled, [[started[0], 'goal-changed']]);
    world.update(1);
    assert(started[1].goalRevision > started[0].goalRevision);
    assert.equal(goap.reportStep(started[0], 'succeeded'), false);
    assert.equal(goap.requestReplan(drone), true);
    assert.deepEqual(canceled[1], [started[1], 'replan-requested']);
    world.update(1);
    assert.equal(started[2].goalRevision, started[1].goalRevision);
    assert.notEqual(started[2].executionId, started[1].executionId);
    assert.equal(goap.reportStep(started[1], 'failed'), false);
    assert.equal(goap.removeAgent(drone), true);
    assert.deepEqual(canceled[2], [started[2], 'agent-removed']);
    assert.equal(goap.removeAgent(drone), false);
    assert.equal(goap.snapshot(drone), undefined);
});

test('round-robin spends one shared expansion per tick', (t) => {
    const { world, goap, add, started } = setup(t, { maxExpansionsPerTick: 1 });
    const first = add();
    const second = add();

    goap.setGoal(first, repairGoal);
    goap.setGoal(second, repairGoal);
    world.update(1);
    world.update(1);
    assert.equal(goap.snapshot(first).status, 'planning');
    assert.equal(goap.snapshot(second).status, 'planning');
    world.update(1);
    assert.equal(started[0].entity, first);
    assert.equal(goap.snapshot(second).status, 'planning');
    world.update(1);
    assert.equal(started[1].entity, second);
});

test('applies the request budget and accepts an already met goal without an expansion', (t) => {
    const { world, goap, add, started } = setup(t, { maxExpansionsPerRequest: 1 });
    const waiting = add();
    const fixed = add({ fixed: true });

    goap.setGoal(waiting, repairGoal);
    goap.setGoal(fixed, repairGoal);
    world.update(1);
    assert.equal(goap.snapshot(waiting).status, 'budget-exhausted');
    assert.equal(goap.snapshot(fixed).status, 'succeeded');
    assert.deepEqual(started, []);
});

test('rejects a stale plan and checks new facts again before each step', (t) => {
    const { world, goap, add, started } = setup(t, { maxExpansionsPerTick: 1 });
    const drone = add();

    goap.setGoal(drone, repairGoal);
    world.update(1);
    drone.ref(Facts).blocked = true;
    world.update(1);
    assert.equal(goap.snapshot(drone).lastFailure, 'conditions-changed');
    assert.deepEqual(started, []);
    world.update(1);
    world.update(1);
    assert.deepEqual(goap.snapshot(drone).plan.steps, ['tool', 'detour']);
    drone.ref(Facts).kit = true;
    assert.equal(goap.reportStep(started[0], 'succeeded'), true);
    world.update(1);
    drone.ref(Facts).blocked = false;
    world.update(1);
    assert.equal(goap.snapshot(drone).status, 'planning');
    assert.equal(started.length, 1);
    world.update(1);
    assert.equal(started[1].actionId, 'repair');
});

test('keeps worlds and reused entity slots isolated', (t) => {
    const a = setup(t);
    const b = setup(t);
    const removed = a.add();
    const other = b.add();

    assert.throws(() => {
        return a.goap.setGoal(other, repairGoal);
    }, /installed world/);
    a.goap.setGoal(removed, repairGoal);
    b.goap.setGoal(other, repairGoal);
    a.world.update(1);
    b.world.update(1);
    assert.equal(a.goap.reportStep(b.started[0], 'succeeded'), false);
    removed.destroy();
    assert.deepEqual(a.canceled, [[a.started[0], 'entity-removed']]);
    assert.deepEqual(b.canceled, []);

    const replacement = a.add();

    assert.equal(replacement.id, removed.id);
    a.goap.setGoal(replacement, repairGoal);
    a.world.update(1);
    assert.equal(a.goap.reportStep(a.started[0], 'succeeded'), false);
    assert.equal(a.goap.reportStep(a.started[1], 'failed'), true);
});

test('reset and load release active work immediately and accept new goals', (t) => {
    const { world, goap, add, started, canceled } = setup(t);
    const first = add();

    goap.setGoal(first, repairGoal);
    world.update(1);
    const saved = world.save();

    assert(!saved.includes('goap'));
    world.reset();
    assert.deepEqual(canceled[0], [started[0], 'entity-removed']);
    assert.equal(goap.reportStep(started[0], 'succeeded'), false);

    const second = add();

    goap.setGoal(second, repairGoal);
    world.update(1);
    world.load(saved);
    assert.deepEqual(canceled[1], [started[1], 'entity-removed']);
    assert.equal(goap.snapshot(second), undefined);

    const third = add();

    goap.setGoal(third, repairGoal);
    world.update(1);
    assert.equal(goap.snapshot(third).currentStep, started[2]);
    world.dispose();
    assert.deepEqual(canceled[2], [started[2], 'disposed']);
    assert.equal(goap.snapshot(third), undefined);
});

test('cloning an agent does not copy an execution and disposal is idempotent', (t) => {
    const { world, goap, add, started, canceled } = setup(t);
    const original = add();

    goap.setGoal(original, repairGoal);
    world.update(1);

    const copy = original.clone();

    assert.equal(goap.snapshot(copy), undefined);
    goap.setGoal(copy, repairGoal);
    world.update(1);
    assert.equal(started[1].entity, copy);
    goap.dispose();
    goap.dispose();
    assert.deepEqual(
        canceled,
        started.map((ticket) => {
            return [ticket, 'disposed'];
        }),
    );
    assert.equal(goap.reportStep(started[1], 'failed'), false);
});
