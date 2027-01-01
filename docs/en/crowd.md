# Crowd separation

[Changelog](changelog/crowd.md)

Helps nearby entities move alongside each other and keep stable waiting positions. It uses the shared spatial index and numeric Position for pedestrians, queues, and local avoidance.

## Install

```sh
pnpm add @forge-ecs/core @forge-ecs/movement @forge-ecs/spatial @forge-ecs/crowd
```

## Example

```ts
import { createWorld } from '@forge-ecs/core';
import { Position } from '@forge-ecs/movement';
import { CrowdBody, createCrowdResolver, registerCrowdTypes } from '@forge-ecs/crowd';

const ecs = createWorld();

ecs.types.component(Position);
registerCrowdTypes(ecs);
ecs.initialize();
const actor = ecs.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(CrowdBody, { radius: 0.2, personalClearance: 0.08, priority: 1 });
const crowd = createCrowdResolver(ecs, {
    cellSize: 1,
    maxBodyRadius: 0.5,
    maxPersonalClearance: 0.3,
});

crowd.sync([actor]);
const result = crowd.resolve(actor, {
    desiredMovement: { x: 0.05, y: 0 },
    maxLateralAdjustment: 0.02,
});
const position = actor.ref(Position);

position.x += result.movement.x;
position.y += result.movement.y;
crowd.update(actor);
crowd.dispose();
ecs.dispose();
```

## How it works

CrowdBody stores radius, personal clearance, and priority. resolve returns allowed movement and a blocking reason without changing Position. Apply the result, then call update before resolving the next participant. orderByCrowdPriority provides a deterministic processing order.

## Responsibilities and limits

Corridor bounds, swept movement checks, and stable waiting slots are included. The package does not plan routes or grant road-crossing permission, and it cannot guarantee recovery from every traffic jam. Index and slots belong to one world and must be rebuilt by the application after loading; dispose is explicit. The new API requires compatible spatial 0.2.0 or later.

[Example source](https://github.com/VitProg/forge-ecs/blob/main/packages/crowd/examples/crowd-separation.ts).

[Recovery example source](https://github.com/VitProg/forge-ecs/blob/main/packages/crowd/examples/crowd-stuck-recovery.ts). Run it with `pnpm --filter @forge-ecs/crowd example:stuck`. The observer's caller-configured threshold only reports sustained lack of progress. Recovery remains caller-owned: this example removes the blocker and retries movement. The library does not teleport entities or choose an automatic recovery action.

## Saving and loading

CrowdBody is saved with the world. The spatial index and waiting-slot reservations remain derived runtime data: after loading, the application rebuilds the index and restores slots according to its queue logic.
