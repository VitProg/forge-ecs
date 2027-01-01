# @forge-ecs/goap

[English](https://forge-ecs.vikbite.eu/goap) · [Русский](https://forge-ecs.vikbite.eu/ru/goap) · [Español](https://forge-ecs.vikbite.eu/es/goap)

Goal-oriented action planning (GOAP) finds a sequence of actions that achieves a goal from the current state. Each action has a cost, a set of prerequisites, and predicted effects. Think of a repair drone. If it already has a kit, it can skip the pickup. If the route changes, the application can ask for a new plan using the updated facts.

## Plan from a snapshot

The domain defines up to 32 named boolean facts. A state assigns a value to every fact. Goals and prerequisites are partial assignments. Actions are edges between states, and applying predicted effects gives the next state. Dijkstra's algorithm searches this graph for a minimum total cost. The same action can lead to different states when other facts differ. Equal-cost choices are deterministic for the same input and action declaration order. Zero-cost cycles terminate because a state is queued again only if its best known cost decreases.

### Setup

From the ForgeECS repository root, build Core and run the two headless examples. The package uses Node.js 22 or later. The entry point `@forge-ecs/goap/planner` can run without loading Core. The ECS controller is available from `@forge-ecs/goap` and uses `@forge-ecs/core@^0.5.0` as a peer dependency.

To try a locally packed build in another project, install it with `npm install ./forge-ecs-goap-0.1.1.tgz`.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @forge-ecs/core build
corepack pnpm --filter @forge-ecs/goap example
```

### Standalone example

The drone gets a kit, visits a dock for clearance, crosses the bay, and repairs the reactor. The plan costs 6.

```ts
import { defineGoapDomain, planGoap } from '@forge-ecs/goap/planner';

const domain = defineGoapDomain({
    facts: ['hasKit', 'hasClearance', 'atReactor', 'reactorOnline'],
    actions: [
        { id: 'getKit', cost: 1, effects: { hasKit: true } },
        { id: 'crossBay', cost: 1, effects: { atReactor: true } },
        { id: 'visitDock', cost: 2, effects: { atReactor: false, hasClearance: true } },
        {
            id: 'repairReactor',
            cost: 2,
            requires: { atReactor: true, hasKit: true, hasClearance: true },
            effects: { reactorOnline: true },
        },
    ],
});

const result = planGoap(domain, domain.encode({}), { reactorOnline: true });

if (result.status !== 'found' || result.cost !== 6) {
    throw new Error('Expected the drone to repair the reactor for a cost of 6.');
}

console.log(`Drone repair: ${result.steps.join(' → ')} (cost ${result.cost})`);
```

[Standalone example source](https://github.com/VitProg/forge-ecs/blob/main/packages/goap/examples/drone-repair.ts)

### Domain and planner API

| API                                       | Behavior                                                                                                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `defineGoapDomain({ facts, actions })`    | Compiles a read-only domain. Fact names and action IDs are unique, nonempty strings. Each action has `id`, a finite nonnegative `cost`, optional `requires`, and optional `effects`. |
| `domain.encode(facts)`                    | Encodes a full state as an unsigned 32-bit number. Omitted facts default to false. Use the same domain to encode and interpret a state.                                              |
| `domain.condition(facts)`                 | Compiles a partial assignment to unsigned `trueMask` and `falseMask`. Omitted facts impose no prerequisite and retain their previous value when used in effects.                     |
| `domain.validateState(state)`             | Checks that the number is an unsigned state mask and uses only bits declared by this domain.                                                                                         |
| `planGoap(domain, start, goal, options?)` | Searches from the encoded `start` for a state matching the partial `goal`.                                                                                                           |

`maxExpansions` is a nonnegative safe integer and defaults to `Number.MAX_SAFE_INTEGER`. `includeStates` defaults to false. An expansion explores the successors of one state. Checking a goal that the search has already reached does not consume an expansion.

| Result             | Meaning                                                                                                                                                                                            |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `found`            | `cost` and ordered action IDs in `steps`. With `includeStates`, `states[0]` is the input and `states[i + 1]` is the prediction after `steps[i]`. A satisfied goal returns an empty plan at cost 0. |
| `unreachable`      | The search exhausted the states reachable from the input.                                                                                                                                          |
| `budget-exhausted` | The expansion limit was reached while there was still work to explore. Reachability remains unknown.                                                                                               |

## Execute a plan in ForgeECS

1. Register the application components and install `createGoap` before `world.initialize()`. Provide a `readFacts` callback that encodes observed state.
2. After initialization, create an entity and call `setGoal`. The update system runs planning and starts the first eligible action.
3. Execute actions through application code. In this example, getting a kit completes on the first update. Repair starts on the second update and completes on the third.
4. Read `snapshot` for the execution status. Dispose the world when finished.

```ts
import { component, createWorld } from '@forge-ecs/core';
import { createGoap, defineGoapDomain } from '@forge-ecs/goap';

const Drone = component(() => {
    return { hasKit: false, reactorOnline: false };
});

const domain = defineGoapDomain({
    facts: ['hasKit', 'reactorOnline'],
    actions: [
        { id: 'getKit', cost: 1, effects: { hasKit: true } },
        {
            id: 'repairReactor',
            cost: 2,
            requires: { hasKit: true },
            effects: { reactorOnline: true },
        },
    ],
});

const world = createWorld();

world.types.component(Drone);

const controller = createGoap(world, domain, {
    readFacts(entity) {
        return domain.encode(entity.read(Drone));
    },
    start(step) {
        if (step.actionId === 'getKit') {
            step.entity.ref(Drone).hasKit = true;

            return 'succeeded';
        }

        return 'running';
    },
    update(step) {
        step.entity.ref(Drone).reactorOnline = true;

        return 'succeeded';
    },
});

world.initialize();

try {
    const drone = world.newEntity()
        .set(Drone, { hasKit: false, reactorOnline: false });

    controller.setGoal(drone, { id: 'reactor-online', facts: { reactorOnline: true } });
    world.update(0.1);
    world.update(0.1);
    world.update(0.1);

    if (
        controller.snapshot(drone)?.status !== 'succeeded' ||
        !drone.read(Drone).reactorOnline
    ) {
        throw new Error('The drone did not repair the reactor.');
    }

    console.log('The drone completed its GOAP plan over three ECS ticks.');
} finally {
    world.dispose();
}
```

[ForgeECS example source](https://github.com/VitProg/forge-ecs/blob/main/packages/goap/examples/drone-repair-ecs.ts)

### Controller options and methods

| Option                    | Default and behavior                                                                                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `readFacts(entity)`       | Required. Returns a mask encoded by this domain from current application data.                                                                            |
| `start(step)`             | Required. Starts the action and returns `running`, `succeeded`, or `failed`.                                                                              |
| `update(step, dtSeconds)` | Optional. Polls an active step on later world updates and returns the same statuses.                                                                      |
| `cancel(step, reason)`    | Optional. Stops work for a canceled or failed step and releases its outstanding reservations.                                                             |
| `order`                   | `0`. Update-system order. Set it after systems that supply facts and before systems that consume work commands when the application uses separate phases. |
| `maxExpansionsPerTick`    | `32`. Shared expansion budget per controller update, allocated round-robin among agents.                                                                  |
| `maxExpansionsPerRequest` | `4096`. Total expansions for one search across all its updates.                                                                                           |
| `includeStates`           | `false`. Attaches predicted masks to accepted plans in snapshots.                                                                                         |

| Method                           | Behavior                                                                                                                                 |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `setGoal(entity, { id, facts })` | Registers a live entity or replaces its goal, increments its goal revision, and queues planning. It cancels any current step.            |
| `requestReplan(entity)`          | Cancels the current step and queues a fresh search for the same goal revision. Returns true if the entity has a goal in this controller. |
| `snapshot(entity)`               | Returns a read-only agent snapshot, or `undefined` when the entity is unregistered or stale.                                             |
| `reportStep(step, result)`       | Queues `succeeded` or `failed` from an external executor. Returns true if the report was accepted.                                       |
| `removeAgent(entity)`            | Cancels and removes its goal, plan, and search. Returns true if the agent was registered. The entity stays alive.                        |
| `dispose()`                      | Cancels all active steps and permanently stops the controller. World disposal calls it automatically.                                    |

### Execution and cancellation contract

The controller revalidates the proposed plan against fresh facts before adopting it and checks prerequisites again before each start. The execution ticket identifies exactly one attempt with `entity`, `gid`, `goalId`, `goalRevision`, `actionId`, `stepIndex`, and `executionId`.

- For synchronous work, apply the actual effects and return `succeeded` from `start`. For work spanning multiple updates, return `running` and complete through `update` or an external result.
- For an external executor, retain the original ticket. Apply the result to application state before calling `reportStep`. The controller processes a report submitted outside its callbacks on its next update. A copied ticket, a duplicate report, or a report for an obsolete ticket returns `false`.
- The controller confirms that the actual facts satisfy all declared effects before advancing. A failed step or a changed condition can trigger replanning from observed facts. A running action owns its own validity checks because starting a step may change its original prerequisites.
- Use `cancel` to stop work and release reservations on `goal-changed`, `replan-requested`, `step-failed`, `conditions-changed`, `agent-removed`, `entity-removed`, or `disposed`. Use the ticket to identify the work being canceled. The application releases or finalizes its own reservations on success.

Run goal changes, explicit replans, removals, and controller disposal outside controller callbacks and stable ECS query passes. Predicted effects belong to the search. Application systems own world mutations and external work.

### Budgets and lifecycle

A search can span several updates. It keeps its original input snapshot until completion, then checks the result against current facts. Both controller budgets accept nonnegative safe integers. A tick budget of 0 allows goal checks without expanding states. A request budget of 0 allows a satisfied goal to complete and otherwise reports exhaustion when an expansion is needed. The budget counts expansions and provides no wall-clock deadline or memory limit. For a terminal result, change the relevant facts, goal, or configuration as appropriate and request a new search.

Each world has its own controller state. Entity destruction, `world.reset()`, and `world.load()` clear agent runtime entries and cancel active work with `entity-removed`. In these hooks the ticket's entity may be stale and structural writes may be unavailable. Keep cleanup data in the executor so it can release work without accessing that entity. A cloned entity needs its own `setGoal` call. Plans, searches, and goals are runtime data. To resume after load, persist application-level goals separately and call `setGoal` on live restored entities.

### Diagnostics and errors

Use `snapshot(entity).status` on a registered agent to distinguish `planning`, `running`, `succeeded`, `unreachable`, and `budget-exhausted`. While `running`, `currentStep` is present only during an active attempt. `stepIndex` tracks progress and `plan.states` can show the forecast. `goalRevision` and the ticket's `executionId` help correlate jobs and ignore outdated results. `lastFailure` can show `failed` or `conditions-changed` after the controller starts replanning. Setting a goal clears this diagnostic.

An invalid domain, unknown fact, non-boolean assignment, invalid state mask, or out-of-range budget throws. A foreign or stale entity passed to `setGoal` also throws. Treat `unreachable`, `budget-exhausted`, and rejected stale tickets as ordinary outcomes. If `start` or `update` throws, the controller attempts step cleanup and propagates the exception.

### Model limits

The model has up to 32 boolean facts, fixed action costs, and one sequential plan per agent. A collection, quantity, or target identity needs an application-level representation. The application also owns goal selection, movement, job allocation, reservations, and any execution in parallel. Optimality applies to the supplied abstract state and costs. Costs accumulate as JavaScript numbers, so choose a scale that keeps total costs finite and preserves the differences you need. The number of reachable states can grow exponentially with the number of facts, so keep the domain focused and use explicit budgets for larger searches.

## See it in a demo

The Settlement demo plans development tasks for a village. The simulation owns jobs, movement, and resource transfers. It feeds observed conditions back to the planner so work can resume when a blocked route changes. [Settlement Showcase](https://forge-ecs.vikbite.eu/showcase/settlement) · [Settlement source](https://github.com/VitProg/forge-ecs-settlement)
