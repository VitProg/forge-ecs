# Utility AI

`@forge-ecs/utility-ai` adds typed utility-based action selection to a ForgeECS world. It evaluates actions independently inside one or more channels, applies decisions, and runs each active action through `enter`, `update`, and `exit` hooks.

A channel represents one concern. For example, movement can choose between patrol and pursuit while combat chooses between firing and holding fire. Each channel has one active action. This package is an action scheduler, not a behavior tree, GOAP planner, or visual graph editor.

## Install

```sh
pnpm add @forge-ecs/core @forge-ecs/utility-ai
```

## Working example

```ts
import { createWorld } from '@forge-ecs/core';
import {
    createUtilityAI,
    defineUtilityAction,
    defineUtilityChannel,
    defineUtilityDomain,
} from '@forge-ecs/utility-ai';

const world = createWorld();
let targetVisible = false;
let weaponReady = true;

const Patrol = defineUtilityAction({
    name: 'Patrol',
    createState: () => {
        return { elapsed: 0 };
    },
    score: () => {
        return targetVisible ? 0.1 : 1;
    },
    update: (context, state) => {
        state.elapsed += context.dtSeconds;
    },
});
const Pursue = defineUtilityAction({
    name: 'Pursue',
    score: () => {
        return targetVisible ? 2 : 0;
    },
    minActiveSeconds: 0.25,
    cooldownSeconds: 0.5,
});
const Fire = defineUtilityAction({
    name: 'Fire',
    score: () => {
        return weaponReady ? 2 : 0;
    },
});
const HoldFire = defineUtilityAction({
    name: 'Hold fire',
    score: () => {
        return weaponReady ? 0 : 1;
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
const Drone = defineUtilityDomain({
    name: 'Drone',
    channels: [Movement, Combat],
});

const ai = createUtilityAI(world, Drone);
const drone = world.newEntity();

ai.add(drone);
world.initialize();

world.update(1 / 60);
ai.request(drone, Movement);
world.update(1 / 60);
const snapshot = ai.getSnapshot(drone);

console.log(snapshot?.channels);

ai.remove(drone);
ai.dispose();
world.dispose();
```

Call `createUtilityAI` before `world.initialize()`. It registers a private agent component and one ordered world update system. `world.update(dtSeconds)` advances the ECS and Utility AI together once per frame. The controller does not need a separate tick call.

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

## Development

```sh
pnpm --filter @forge-ecs/utility-ai build
pnpm --filter @forge-ecs/utility-ai typecheck
pnpm --filter @forge-ecs/utility-ai test
```

[Package source](https://github.com/VitProg/forge-ecs/tree/main/packages/utility-ai/src) · [Package README](https://github.com/VitProg/forge-ecs/tree/main/packages/utility-ai)
