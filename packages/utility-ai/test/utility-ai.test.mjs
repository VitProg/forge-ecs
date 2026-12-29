import assert from 'node:assert/strict';
import test from 'node:test';
import { component, createWorld } from '@forge-ecs/core';
import {
    createUtilityAI,
    defineUtilityAction,
    defineUtilityChannel,
    defineUtilityDomain,
} from '@forge-ecs/utility-ai';

function setup(channels) {
    const world = createWorld();
    const domain = defineUtilityDomain({ channels });
    const ai = createUtilityAI(world, domain);

    world.initialize();
    const entity = world.newEntity();

    ai.add(entity);

    return { world, ai, entity };
}

function active(ai, entity, channel) {
    return ai.getSnapshot(entity)?.channels.find((entry) => {
        return entry.channel === channel;
    })?.active?.action;
}

test('parallel channels, stable ties, and explicit request cadence', () => {
    let attackScore = 0;
    const patrol = defineUtilityAction({
        score: () => {
            return 5;
        },
    });
    const tied = defineUtilityAction({
        score: () => {
            return 5;
        },
    });
    const attack = defineUtilityAction({
        score: () => {
            return attackScore;
        },
    });
    const movement = defineUtilityChannel({
        actions: [patrol, tied],
        thinkIntervalSeconds: 10,
    });
    const combat = defineUtilityChannel({ actions: [attack] });
    const runtime = setup([movement, combat]);

    runtime.world.systems.update(0.1);
    assert.equal(active(runtime.ai, runtime.entity, movement), patrol);
    assert.equal(active(runtime.ai, runtime.entity, combat), attack);
    attackScore = 100;
    runtime.world.systems.update(0.1);
    assert.equal(active(runtime.ai, runtime.entity, combat), attack);
    runtime.ai.request(runtime.entity, combat);
    runtime.world.systems.update(0.1);
    assert.equal(active(runtime.ai, runtime.entity, movement), patrol);
    assert.equal(active(runtime.ai, runtime.entity, combat), attack);

    runtime.ai.dispose();
    runtime.world.dispose();
});

test('createState keeps independent mutable state for agents sharing descriptors', () => {
    const createdStates = [];
    const stateful = defineUtilityAction({
        score: () => {
            return 1;
        },
        createState: () => {
            const state = { elapsed: 0 };

            createdStates.push(state);

            return state;
        },
        update: (context, state) => {
            state.elapsed += context.dtSeconds;
        },
    });
    const channel = defineUtilityChannel({ actions: [stateful] });
    const runtime = setup([channel]);
    const secondEntity = runtime.world.newEntity();

    runtime.ai.add(secondEntity);

    runtime.world.systems.update(0.1);
    assert.equal(createdStates.length, 2);
    assert.notEqual(createdStates[0], createdStates[1]);
    createdStates[0].elapsed = 5;
    runtime.world.systems.update(0.1);
    assert.equal(createdStates[0].elapsed, 5.1);
    assert.equal(createdStates[1].elapsed, 0.2);

    runtime.ai.dispose();
    runtime.world.dispose();
});

test('cloned internal agent markers do not share controller registration or lifecycle state', () => {
    const createdStates = [];
    let exits = 0;
    const action = defineUtilityAction({
        score: () => {
            return 1;
        },
        createState: () => {
            const state = { serial: createdStates.length };

            createdStates.push(state);

            return state;
        },
        exit: () => {
            exits += 1;
        },
    });
    const channel = defineUtilityChannel({ actions: [action] });
    const runtime = setup([channel]);

    runtime.world.systems.update(0.1);
    const clone = runtime.entity.clone();

    assert.equal(runtime.ai.getSnapshot(clone), undefined);

    runtime.ai.remove(clone);
    assert.equal(exits, 0);
    assert.equal(active(runtime.ai, runtime.entity, channel), action);

    runtime.ai.add(clone);
    runtime.world.systems.update(0.1);
    assert.equal(createdStates.length, 2);
    assert.notEqual(createdStates[0], createdStates[1]);
    assert.equal(active(runtime.ai, clone, channel), action);
    assert.equal(active(runtime.ai, runtime.entity, channel), action);

    runtime.ai.remove(clone);
    assert.equal(exits, 1);
    assert.equal(active(runtime.ai, runtime.entity, channel), action);

    runtime.ai.dispose();
    assert.equal(exits, 2);
    runtime.world.dispose();
});

test('competing actions reevaluate only after the configured think cadence', () => {
    let firstScore = 10;
    let secondScore = 0;
    const first = defineUtilityAction({
        score: () => {
            return firstScore;
        },
    });
    const second = defineUtilityAction({
        score: () => {
            return secondScore;
        },
    });
    const channel = defineUtilityChannel({
        actions: [first, second],
        thinkIntervalSeconds: 1,
    });
    const runtime = setup([channel]);

    runtime.world.systems.update(0.25);
    assert.equal(active(runtime.ai, runtime.entity, channel), first);
    firstScore = 0;
    secondScore = 20;

    runtime.world.systems.update(0.6);
    assert.equal(active(runtime.ai, runtime.entity, channel), first);
    runtime.world.systems.update(0.5);
    assert.equal(active(runtime.ai, runtime.entity, channel), second);

    runtime.ai.dispose();
    runtime.world.dispose();
});

test('min active time and switch threshold use the current action score', () => {
    let currentScore = 10;
    let candidateScore = 0;
    const current = defineUtilityAction({
        score: () => {
            return currentScore;
        },
        minActiveSeconds: 1,
    });
    const candidate = defineUtilityAction({
        score: () => {
            return candidateScore;
        },
    });
    const channel = defineUtilityChannel({
        actions: [current, candidate],
        switchThreshold: 0.5,
    });
    const runtime = setup([channel]);

    runtime.world.systems.update(0.1);
    candidateScore = 20;
    runtime.ai.request(runtime.entity, channel);
    runtime.world.systems.update(0.2);
    assert.equal(active(runtime.ai, runtime.entity, channel), current);
    candidateScore = 10.4;
    runtime.world.systems.update(1.1);
    runtime.ai.request(runtime.entity, channel);
    runtime.world.systems.update(0.1);
    assert.equal(active(runtime.ai, runtime.entity, channel), current);
    candidateScore = 12;
    runtime.ai.request(runtime.entity, channel);
    runtime.world.systems.update(0.1);
    assert.equal(active(runtime.ai, runtime.entity, channel), candidate);

    runtime.ai.dispose();
    runtime.world.dispose();
});

test('cooldown remains attached to an action after switching through another action', () => {
    const scores = { first: 10, second: 0, third: 0 };
    const first = defineUtilityAction({
        score: () => {
            return scores.first;
        },
        cooldownSeconds: 10,
    });
    const second = defineUtilityAction({
        score: () => {
            return scores.second;
        },
    });
    const third = defineUtilityAction({
        score: () => {
            return scores.third;
        },
    });
    const channel = defineUtilityChannel({ actions: [first, second, third] });
    const runtime = setup([channel]);

    runtime.world.systems.update(0.1);
    scores.first = 0;
    scores.second = 20;
    runtime.ai.request(runtime.entity, channel);
    runtime.world.systems.update(0.1);
    scores.second = 0;
    scores.third = 30;
    runtime.ai.request(runtime.entity, channel);
    runtime.world.systems.update(0.1);
    scores.third = 0;
    scores.first = 40;
    runtime.ai.request(runtime.entity, channel);
    runtime.world.systems.update(0.1);
    assert.equal(active(runtime.ai, runtime.entity, channel), third);

    runtime.ai.dispose();
    runtime.world.dispose();
});

test('pause, resume, removal, and repeated disposal preserve lifecycle cleanup', () => {
    let firstScore = 5;
    let nextScore = 0;
    let updates = 0;
    let exits = 0;
    const first = defineUtilityAction({
        score: () => {
            return firstScore;
        },
        update: () => {
            updates += 1;
        },
        exit: () => {
            exits += 1;
        },
    });
    const next = defineUtilityAction({
        score: () => {
            return nextScore;
        },
    });
    const channel = defineUtilityChannel({ actions: [first, next] });
    const runtime = setup([channel]);

    runtime.world.systems.update(0.1);
    runtime.ai.pause(runtime.entity, channel);
    nextScore = 10;
    runtime.ai.request(runtime.entity, channel);
    runtime.world.systems.update(0.1);
    assert.equal(updates, 1);
    assert.equal(active(runtime.ai, runtime.entity, channel), first);
    runtime.ai.resume(runtime.entity, channel);
    runtime.world.systems.update(0.1);
    assert.equal(active(runtime.ai, runtime.entity, channel), next);
    runtime.ai.remove(runtime.entity);
    runtime.ai.remove(runtime.entity);
    assert.equal(exits, 1);

    nextScore = 0;
    runtime.ai.add(runtime.entity);
    runtime.world.systems.update(0.1);
    runtime.ai.dispose();
    runtime.ai.dispose();
    assert.equal(exits, 2);
    runtime.world.dispose();
});

test('stale and foreign entities plus channels from another domain are handled safely', () => {
    const action = defineUtilityAction({
        score: () => {
            return 1;
        },
    });
    const channel = defineUtilityChannel({ actions: [action] });
    const otherChannel = defineUtilityChannel({ actions: [action] });
    const runtime = setup([channel]);
    const otherWorld = createWorld();

    otherWorld.initialize();
    const foreign = otherWorld.newEntity();

    assert.throws(() => {
        runtime.ai.add(foreign);
    }, /installed world/);
    assert.throws(() => {
        runtime.ai.request(runtime.entity, otherChannel);
    }, /domain/);
    runtime.world.systems.update(0.1);
    const gid = runtime.entity.gid;

    runtime.entity.destroy();
    runtime.world.systems.update(0.1);
    const replacement = runtime.world.newEntity();

    assert.equal(runtime.world.resolve(gid), undefined);
    assert.equal(runtime.ai.getSnapshot(runtime.entity), undefined);
    runtime.ai.add(replacement);
    runtime.world.systems.update(0.1);
    assert.equal(active(runtime.ai, replacement, channel), action);

    runtime.ai.dispose();
    runtime.world.dispose();
    otherWorld.dispose();
});

test('all channel scores run before action updates in the same world tick', () => {
    let updated = false;
    const early = defineUtilityAction({
        score: () => {
            return 2;
        },
        update: () => {
            updated = true;
        },
    });
    const before = defineUtilityAction({
        score: () => {
            return updated ? 0 : 1;
        },
    });
    const after = defineUtilityAction({
        score: () => {
            return updated ? 3 : 0;
        },
    });
    const earlyChannel = defineUtilityChannel({ actions: [early] });
    const laterChannel = defineUtilityChannel({ actions: [before, after] });
    const runtime = setup([earlyChannel, laterChannel]);

    runtime.world.systems.update(0.1);
    assert.equal(active(runtime.ai, runtime.entity, laterChannel), before);
    runtime.world.systems.update(0.1);
    assert.equal(active(runtime.ai, runtime.entity, laterChannel), after);

    runtime.ai.dispose();
    runtime.world.dispose();
});

test('an entity destroyed during enter is skipped by later phases and channels', () => {
    let destroyedEntity;
    let otherEntries = 0;
    let otherUpdates = 0;
    const destroy = defineUtilityAction({
        score: () => {
            return 2;
        },
        enter: () => {
            destroyedEntity.destroy();
        },
    });
    const observe = defineUtilityAction({
        score: () => {
            return 1;
        },
        enter: () => {
            otherEntries += 1;
        },
        update: () => {
            otherUpdates += 1;
        },
    });
    const firstChannel = defineUtilityChannel({ actions: [destroy] });
    const secondChannel = defineUtilityChannel({ actions: [observe] });
    const runtime = setup([firstChannel, secondChannel]);

    destroyedEntity = runtime.entity;

    runtime.world.systems.update(0.1);

    assert.equal(runtime.entity.isAlive, false);
    assert.equal(otherEntries, 0);
    assert.equal(otherUpdates, 0);
    assert.equal(runtime.ai.getSnapshot(runtime.entity), undefined);

    runtime.ai.dispose();
    runtime.world.dispose();
});

test('structural controller calls from callbacks are rejected without reentrant cleanup', () => {
    let runtime;
    let channel;
    let rejected = 0;
    const action = defineUtilityAction({
        score: () => {
            return 1;
        },
        update: () => {
            assert.throws(() => {
                runtime.ai.remove(runtime.entity);
            }, /during an update or action callback/);
            rejected += 1;
        },
    });

    channel = defineUtilityChannel({ actions: [action] });
    runtime = setup([channel]);

    runtime.world.systems.update(0.1);

    assert.equal(rejected, 1);
    assert.equal(active(runtime.ai, runtime.entity, channel), action);
    runtime.ai.dispose();
    runtime.world.dispose();
});

test('callback requests are deferred to the next tick and bypass cadence', () => {
    let runtime;
    let channel;
    let nextScore = 0;
    let updateCount = 0;
    const first = defineUtilityAction({
        score: () => {
            return 10;
        },
        update: () => {
            updateCount += 1;

            if (updateCount === 1) {
                nextScore = 20;
                runtime.ai.request(runtime.entity, channel);
            }
        },
    });
    const next = defineUtilityAction({
        score: () => {
            return nextScore;
        },
    });

    channel = defineUtilityChannel({
        actions: [first, next],
        thinkIntervalSeconds: 100,
    });
    runtime = setup([channel]);

    runtime.world.systems.update(0.1);
    assert.equal(active(runtime.ai, runtime.entity, channel), first);
    runtime.world.systems.update(0.1);
    assert.equal(active(runtime.ai, runtime.entity, channel), next);

    runtime.ai.dispose();
    runtime.world.dispose();
});

test('duplicate descriptor references are rejected when composed', () => {
    const action = defineUtilityAction({
        score: () => {
            return 1;
        },
    });
    const channel = defineUtilityChannel({ actions: [action] });

    assert.throws(() => {
        defineUtilityChannel({ actions: [action, action] });
    }, /twice/);
    assert.throws(() => {
        defineUtilityDomain({ channels: [channel, channel] });
    }, /twice/);
});

test('agent scores use per-entity components and mutable action state is isolated', () => {
    const Sensor = component(() => {
        return { visible: false };
    });
    const Weapon = component(() => {
        return { ready: false };
    });
    const observedStates = new Map();
    const patrol = defineUtilityAction({
        score({ entity }) {
            return entity.read(Sensor).visible ? 0.1 : 1;
        },
    });
    const pursue = defineUtilityAction({
        score({ entity }) {
            return entity.read(Sensor).visible ? 2 : 0;
        },
    });
    const fire = defineUtilityAction({
        score({ entity }) {
            return entity.read(Weapon).ready ? 2 : 0;
        },
    });
    const holdFire = defineUtilityAction({
        score({ entity }) {
            return entity.read(Weapon).ready ? 0 : 1;
        },
    });
    const observe = defineUtilityAction({
        score() {
            return 1;
        },
        createState() {
            return { ticks: 0 };
        },
        update({ entity }, state) {
            state.ticks += 1;
            observedStates.set(entity, state);
        },
    });
    const movement = defineUtilityChannel({
        actions: [patrol, pursue],
    });
    const combat = defineUtilityChannel({
        actions: [fire, holdFire],
    });
    const observation = defineUtilityChannel({
        actions: [observe],
    });
    const domain = defineUtilityDomain({
        channels: [movement, combat, observation],
    });
    const world = createWorld();

    world.types
        .component(Sensor)
        .component(Weapon);
    const ai = createUtilityAI(world, domain);

    world.initialize();
    const visibleReady = world
        .newEntity()
        .set(Sensor, { visible: true })
        .set(Weapon, { ready: true });
    const hiddenEmpty = world
        .newEntity()
        .set(Sensor, { visible: false })
        .set(Weapon, { ready: false });

    ai.add(visibleReady);
    ai.add(hiddenEmpty);
    world.update(0.1);

    assert.equal(active(ai, visibleReady, movement), pursue);
    assert.equal(active(ai, visibleReady, combat), fire);
    assert.equal(active(ai, hiddenEmpty, movement), patrol);
    assert.equal(active(ai, hiddenEmpty, combat), holdFire);

    const visibleState = observedStates.get(visibleReady);
    const hiddenState = observedStates.get(hiddenEmpty);

    assert.ok(visibleState);
    assert.ok(hiddenState);
    assert.notEqual(visibleState, hiddenState);
    visibleState.ticks = 10;
    world.update(0.1);

    assert.equal(observedStates.get(visibleReady), visibleState);
    assert.equal(observedStates.get(hiddenEmpty), hiddenState);
    assert.equal(visibleState.ticks, 11);
    assert.equal(hiddenState.ticks, 2);

    ai.dispose();
    world.dispose();
});
