# @forge-ecs/utility-ai

[Changelog](CHANGELOG.md)

Typed utility-based action selection for ForgeECS. It evaluates actions independently in one or more channels, applies decisions, and runs each active action through `enter`, `update`, and `exit` hooks.

Use channels for concurrent concerns. An agent can patrol or pursue in its movement channel while independently choosing to fire or hold fire in combat. Actions are plain typed descriptors. The package is a small action scheduler, not a behavior tree, GOAP planner, or visual graph editor.

## Install

```sh
pnpm add @forge-ecs/core @forge-ecs/utility-ai
```

## Example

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

Create the controller before `ecs.initialize()`. It registers an internal component and one ordered update system. Advance Utility AI through `ecs.update(dtSeconds)` once per host frame. The controller has no separate tick method.

## Decisions and timing

Each channel selects independently. The final score is `rawScore * baseBias + additiveBias`, with defaults of `1` and `0`. The first registered action wins an exact tie. `thinkIntervalSeconds` controls reevaluation cadence and defaults to zero, which evaluates every world update. `switchThreshold` keeps the current action unless a different action beats its current score by more than the threshold. `minActiveSeconds` prevents early exit. Each action's `cooldownSeconds` is tracked separately after exit.

`ai.request(entity, channel?)` requests an early evaluation. Omitting the channel requests all channels. Requests from action callbacks are deferred to the next tick, bypass cadence, and never reevaluate recursively in the same tick.

Each world update has three phases: evaluate every eligible channel, apply all transitions, then update all active actions. This keeps scoring independent from action-update order.

## State and cleanup

`createState` creates mutable state for one agent's activation of an action. TypeScript infers its type for `enter`, `update`, and `exit`. A non-empty state type requires a factory. State is isolated per agent and channel. Callbacks receive `entity`, `world`, `dtSeconds`, and simulation `nowSeconds` through `UtilityContext`.

`pause` and `resume` stop or restart evaluation and action updates for one or all channels. `remove` runs exits and removes the agent. `dispose` cleans remaining live agents and is idempotent. `getSnapshot` returns a frozen read-only view of channel decisions, scores, pause state, and timing.

A stale entity registration is dropped on the next runtime update. The runtime skips `exit` for an already-destroyed entity because its components are no longer safe to read. Snapshots for stale or unregistered entities are `undefined`. Calls to `add`, `remove`, `pause`, `resume`, or `dispose` from action callbacks are rejected. `request` is allowed and deferred. Callbacks and mutable action state are runtime values and are not serialized.

## Runnable enemy-drone example

The runnable example at [enemy-drone.ts](examples/enemy-drone.ts) uses `Position`, `Sensor`, and `Energy` components. Its `Movement` channel chooses between `Patrol` and `ApproachThreat`, while `Combat` chooses between `HoldFire` and `FirePulse`. The movement actions keep an `elapsed` timer in `createState`.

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

See the [source](https://github.com/VitProg/forge-ecs/tree/main/packages/utility-ai/src) or the [English](https://forge-ecs.vikbite.eu/utility-ai), [Russian](https://forge-ecs.vikbite.eu/ru/utility-ai), and [Spanish](https://forge-ecs.vikbite.eu/es/utility-ai) guides.
