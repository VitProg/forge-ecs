# @forge-ecs/utility-ai

Typed utility-based action selection for ForgeECS. It evaluates actions independently in one or more channels, applies decisions, and runs each active action through `enter`, `update`, and `exit` hooks.

Use channels for concurrent concerns. An agent can patrol or pursue in its movement channel while independently choosing to fire or hold fire in combat. Actions are plain typed descriptors. The package is a small action scheduler, not a behavior tree, GOAP planner, or visual graph editor.

## Install

```sh
pnpm add @forge-ecs/core @forge-ecs/utility-ai
```

## Example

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
    enter: () => {
        console.log('Start patrol');
    },
    update: (context, state) => {
        state.elapsed += context.dtSeconds;
    },
    exit: () => {
        console.log('Stop patrol');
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
    score: () => {
        return weaponReady ? 2 : 0;
    },
});
const HoldFire = defineUtilityAction({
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
const DroneAI = defineUtilityDomain({
    name: 'Drone',
    channels: [Movement, Combat],
});

const ai = createUtilityAI(world, DroneAI);
const drone = world.newEntity();

ai.add(drone);
world.initialize();

world.update(1 / 60);
ai.request(drone, Movement);
world.update(1 / 60);
console.log(ai.getSnapshot(drone)?.channels);

ai.remove(drone);
ai.dispose();
world.dispose();
```

Create the controller before `world.initialize()`. It registers an internal component and one ordered update system. Advance Utility AI through `world.update(dtSeconds)` once per host frame. The controller has no separate tick method.

## Decisions and timing

Each channel selects independently. The final score is `rawScore * baseBias + additiveBias`, with defaults of `1` and `0`. The first registered action wins an exact tie. `thinkIntervalSeconds` controls reevaluation cadence and defaults to zero, which evaluates every world update. `switchThreshold` keeps the current action unless a different action beats its current score by more than the threshold. `minActiveSeconds` prevents early exit. Each action's `cooldownSeconds` is tracked separately after exit.

`ai.request(entity, channel?)` requests an early evaluation. Omitting the channel requests all channels. Requests from action callbacks are deferred to the next tick, bypass cadence, and never reevaluate recursively in the same tick.

Each world update has three phases: evaluate every eligible channel, apply all transitions, then update all active actions. This keeps scoring independent from action-update order.

## State and cleanup

`createState` creates mutable state for one agent's activation of an action. TypeScript infers its type for `enter`, `update`, and `exit`. A non-empty state type requires a factory. State is isolated per agent and channel. Callbacks receive `entity`, `world`, `dtSeconds`, and simulation `nowSeconds` through `UtilityContext`.

`pause` and `resume` stop or restart evaluation and action updates for one or all channels. `remove` runs exits and removes the agent. `dispose` cleans remaining live agents and is idempotent. `getSnapshot` returns a frozen read-only view of channel decisions, scores, pause state, and timing.

A stale entity registration is dropped on the next runtime update. The runtime skips `exit` for an already-destroyed entity because its components are no longer safe to read. Snapshots for stale or unregistered entities are `undefined`. Calls to `add`, `remove`, `pause`, `resume`, or `dispose` from action callbacks are rejected. `request` is allowed and deferred. Callbacks and mutable action state are runtime values and are not serialized.

## Development

```sh
pnpm --filter @forge-ecs/utility-ai build
pnpm --filter @forge-ecs/utility-ai typecheck
pnpm --filter @forge-ecs/utility-ai test
```

See the [source](https://github.com/VitProg/forge-ecs/tree/main/packages/utility-ai/src) or the [English](https://forge-ecs.vikbite.eu/utility-ai), [Russian](https://forge-ecs.vikbite.eu/ru/utility-ai), and [Spanish](https://forge-ecs.vikbite.eu/es/utility-ai) guides.
