# @forge-ecs/crowd

[Changelog](CHANGELOG.md)

World-bound local movement separation for ForgeECS. It reads the shared numeric `Position` from `@forge-ecs/movement` and uses `@forge-ecs/spatial` for reusable broadphase candidate queries.

## Install

```sh
pnpm add @forge-ecs/core @forge-ecs/movement @forge-ecs/spatial @forge-ecs/crowd
```

## Quick start

```ts
import { createWorld } from '@forge-ecs/core';
import { Position } from '@forge-ecs/movement';
import { CrowdBody, createCrowdResolver, registerCrowdTypes } from '@forge-ecs/crowd';

const world = createWorld();

world.types.component(Position);
registerCrowdTypes(world);
world.initialize();

const agent = world.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(CrowdBody, { radius: 0.2, personalClearance: 0.08, priority: 1 });
const crowd = createCrowdResolver(world, {
    cellSize: 1,
    maxBodyRadius: 0.5,
    maxPersonalClearance: 0.3,
});

crowd.sync([agent]);
const result = crowd.resolve(agent, {
    desiredMovement: { x: 0.1, y: 0 },
    maxLateralAdjustment: 0.1,
});
const position = agent.ref(Position);

position.x += result.movement.x;
position.y += result.movement.y;
crowd.update(agent);

crowd.dispose();
world.dispose();
```

## Movement and ordering

`resolve` reads the agent's authoritative `Position` and `CrowdBody`, then returns an allowed movement delta. It does not write `Position` or run path-following. Process agents in a deterministic order, apply each returned delta through the path/movement owner, and call `crowd.update(entity)` immediately before resolving the next agent. That update publishes the applied ECS position to the shared spatial index. `orderByCrowdPriority` sorts by `CrowdBody.priority` descending, then by local entity ID.

`CrowdBody.radius` and `personalClearance` are the authoritative size values for all participants. Resolver limits `maxBodyRadius` and `maxPersonalClearance` guard the broadphase search range. Values exceeding those limits throw. Optional corridor input supplies an origin, tangent, half-width, and maximum lateral adjustment. If an entity begins outside the safe corridor, each accepted movement may return it toward the boundary by a bounded amount. It is not teleported back into the corridor.

When a resolver selects a lateral passing side, it keeps that side for the exact entity generation. A small cost bias avoids flipping sides after minor position changes while still allowing a switch when the remembered side has no safe candidate. `corridor.preferredSide` explicitly controls a request and bypasses the remembered preference. `clear`, `sync`, `remove`, and `dispose` clear the corresponding derived choices. This local hysteresis reduces side oscillation but does not guarantee that every encounter will clear.

`blockedReason` is `none`, `neighbor`, `corridor`, or `zero-movement`. It describes why this local request was held or accepted. The package does not promise that every geometric arrangement will eventually become unblocked.

`createCrowdProgressObserver(world, { stuckAfterSeconds })` optionally observes actual ECS displacement after the movement owner applies a step. It emits one `CrowdStuckObservation` for an uninterrupted no-progress interval, keyed by the exact entity GID. `minimumProgressDistance` controls how much actual displacement clears that interval. The observation is a signal only. The caller chooses whether to wait, revise a route, or try another safe request. It never bypasses the resolver, corridor, or swept collision checks. Call `remove` when an entity leaves, `reset` after rebasing a live world, `clear` when replacing the tracked set, and `dispose` when the world-bound observer ends.

## Index and slots lifecycle

Call `sync(entities)` to rebuild membership, `update(entity)` after an applied position change, and `remove(entity)` when an entity leaves participation. `sync` clears before iterating and can leave a partial index if iteration or validation throws. For normal ticks, update only changed members to avoid rebuilding the whole index. `clear` removes all indexed positions and `dispose` closes the resolver.

`createStableSlotAllocator(world)` provides deterministic integer slots scoped to exact live entity identities in one world. Stale owners are pruned on acquisition and lookup or with `pruneStale`. `stableSlotPosition` maps an allocated slot to a point along a supplied tangent. Slot state is derived allocation data. ECS positions remain authoritative.

The spatial index and stable slot reservations are runtime-only derived state and are not restored by ECS snapshots. Recreate the resolver and rebuild index membership after reset or snapshot load. Applications that need persistent waiting assignments must store their own stable assignment component and restore allocator membership from it.

`CrowdBody` has a versioned stable ID, so its numeric radius, clearance, and priority survive `World.save()` and `World.load()`. Spatial buffers and slot reservations remain runtime-derived and must be rebuilt separately.

Runnable examples: [crowd-separation.ts](examples/crowd-separation.ts) and [crowd-stuck-recovery.ts](examples/crowd-stuck-recovery.ts). Run the latter with `pnpm --filter @forge-ecs/crowd example:stuck` to see a sustained blockage reported and movement resume after the caller removes an obstacle.

## Development

```sh
pnpm --filter @forge-ecs/crowd typecheck
pnpm --filter @forge-ecs/crowd test
pnpm --filter @forge-ecs/crowd example
```
