# Utility AI

[Changelog](changelog/utility-ai.md)

`@forge-ecs/utility-ai` adds typed utility-based action selection to a ForgeECS world. It evaluates actions independently inside one or more channels, applies decisions, and runs each active action through `enter`, `update`, and `exit` hooks.

A channel represents one concern. For example, movement can choose between patrol and pursuit while combat chooses between firing and holding fire. Each channel has one active action. This package is an action scheduler, not a behavior tree, GOAP planner, or visual graph editor.

## Install

```sh
pnpm add @forge-ecs/core @forge-ecs/utility-ai
```

## Working example

```ts
import { component, createWorld } from '@forge-ecs/core';
import {
    createUtilityAI,
    defineUtilityAction,
    defineUtilityChannel,
    defineUtilityDomain,
} from '@forge-ecs/utility-ai';

const Sensor = component(() => {
    return { visible: false };
});
const Weapon = component(() => {
    return { ready: false };
});

const Patrol = defineUtilityAction({
    name: 'Patrol',
    createState() {
        return { elapsed: 0 };
    },
    score({ entity }) {
        return entity.read(Sensor).visible ? 0.1 : 1;
    },
    update({ dtSeconds }, state) {
        state.elapsed += dtSeconds;
    },
});
const Pursue = defineUtilityAction({
    name: 'Pursue',
    score({ entity }) {
        return entity.read(Sensor).visible ? 2 : 0;
    },
    minActiveSeconds: 0.25,
    cooldownSeconds: 0.5,
});
const Fire = defineUtilityAction({
    name: 'Fire',
    score({ entity }) {
        return entity.read(Weapon).ready ? 2 : 0;
    },
});
const HoldFire = defineUtilityAction({
    name: 'HoldFire',
    score({ entity }) {
        return entity.read(Weapon).ready ? 0 : 1;
    },
});
const Movement = defineUtilityChannel({
    name: 'Movement',
    actions: [Patrol, Pursue],
    thinkIntervalSeconds: 0.1,
    switchThreshold: 0.15,
});
const Combat = defineUtilityChannel({
    name: 'Combat',
    actions: [Fire, HoldFire],
    thinkIntervalSeconds: 0.05,
});
const DroneAI = defineUtilityDomain({
    name: 'Drone',
    channels: [Movement, Combat],
});

const ecs = createWorld();

ecs.types
    .component(Sensor)
    .component(Weapon);
const ai = createUtilityAI(ecs, DroneAI);

ecs.initialize();

const drone = ecs
    .newEntity()
    .set(Sensor, { visible: true })
    .set(Weapon, { ready: true });
const scout = ecs
    .newEntity()
    .set(Sensor, { visible: false })
    .set(Weapon, { ready: false });

ai.add(drone);
ai.add(scout);
ecs.update(1 / 60);
ai.request(scout, Movement);
ecs.update(1 / 60);

console.log(ai.getSnapshot(drone)?.channels);
console.log(ai.getSnapshot(scout)?.channels);

ai.remove(drone);
ai.remove(scout);
ai.dispose();
ecs.dispose();
```

The `Sensor` and `Weapon` components are registered before initialization, then each agent receives its own values after `ecs.initialize()`. Scores read gameplay facts from `context.entity`. `createState` holds mutable action runtime state separately per agent. Use world resources or state for genuinely shared data and services, not per-agent sensor or weapon facts.

Call `createUtilityAI` before `ecs.initialize()`. It registers a private agent component and one ordered world update system. `ecs.update(dtSeconds)` advances the ECS and Utility AI together once per frame. The controller does not need a separate tick call.

## Scores and choices

Each action returns a raw score from `score(context)`. The runtime applies `rawScore * baseBias + additiveBias`. Bias defaults are `1` and `0`. If two actions tie, the first registered action wins.

Channels evaluate independently. `thinkIntervalSeconds` sets the reevaluation interval. Its default of zero evaluates on every world update. `switchThreshold` keeps the current action unless a different action's score is greater than the current score plus that threshold. `minActiveSeconds` prevents an action from exiting too early. `cooldownSeconds` is tracked separately for each action after it exits.

`ai.request(entity, channel?)` bypasses the scheduled think time. Without a channel, it requests every channel. A request made inside an action callback is deferred to the next tick. It bypasses cadence without recursively reevaluating in the current tick.

The runtime uses three phases per world update: evaluate all eligible channels, apply all transitions, then update all active actions. This gives every channel the same pre-update view when it scores.

## State and lifecycle

`createState` creates mutable per-agent state when an action enters. TypeScript infers the returned type for the action's `enter`, `update`, and `exit` callbacks. A custom non-empty state type requires a factory. State is isolated per agent and channel. Every callback receives a `UtilityContext` with `entity`, `world`, `dtSeconds`, and simulation `nowSeconds`.

`pause(entity, channel?)` and `resume(entity, channel?)` stop or restart evaluation and action updates. `remove(entity)` exits active actions and removes the agent. `dispose()` exits actions for remaining live agents and is safe to call more than once. `getSnapshot(entity)` returns a frozen read-only view of current and requested actions, scores, pause state, and timing.

If an entity is destroyed outside the controller, the runtime discards its stale registration on the next world update. It skips `exit` for an entity already destroyed because its components are no longer safe to read. A snapshot for a stale or unregistered entity is `undefined`.

Calls to `add`, `remove`, `pause`, `resume`, and `dispose` from action callbacks are rejected to prevent reentrant structural changes. `request` is allowed and deferred. The package does not serialize callbacks or mutable action state.

## Runnable enemy-drone example

The runnable example at [enemy-drone.ts](https://github.com/VitProg/forge-ecs/blob/main/packages/utility-ai/examples/enemy-drone.ts) uses `Position`, `Sensor`, and `Energy` components. Its `Movement` channel chooses between `Patrol` and `ApproachThreat`, while `Combat` chooses between `HoldFire` and `FirePulse`. The movement actions keep an `elapsed` timer in `createState`.

Run it from the repository root:

```sh
corepack pnpm --filter @forge-ecs/utility-ai example
```

The first update starts in `Patrol` and `HoldFire`. The example then sets the sensor visible at distance `3`, requests both channels, and checks for `ApproachThreat` and `FirePulse`. It prints the choices and removes the agent before disposing the world. This is a headless behavior example with no rendering or UI.

## Development

```sh
pnpm --filter @forge-ecs/utility-ai build
pnpm --filter @forge-ecs/utility-ai typecheck
pnpm --filter @forge-ecs/utility-ai test
```

[Package source](https://github.com/VitProg/forge-ecs/tree/main/packages/utility-ai/src) · [Package README](https://github.com/VitProg/forge-ecs/tree/main/packages/utility-ai)
