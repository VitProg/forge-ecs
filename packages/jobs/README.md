# @forge-ecs/jobs

[English](https://forge-ecs.vikbite.eu/jobs) · [Русский](https://forge-ecs.vikbite.eu/ru/jobs) · [Español](https://forge-ecs.vikbite.eu/es/jobs)

## Job queues for application work

Use Jobs when a simulation or service needs to track work orders and prevent two workers from claiming the same order. Each worker can hold one claim per queue. The application chooses eligible jobs and workers, priorities, execution, resource accounting and persistence. Jobs is synchronous and in memory.

## When to use it

Choose Jobs for explicit assignment and retry lifecycles. Use the root export for headless applications or any runtime without ECS. Add the separate ECS adapter when entity removal should release assignments automatically. For path planning, resource reservations or deciding what to do next, connect your own logic or use [Inventory](https://forge-ecs.vikbite.eu/inventory) and [GOAP](https://forge-ecs.vikbite.eu/goap).

## Install

Node.js 22 or later is required. Install the root package for a headless queue. Install Core as an optional peer when using the ECS adapter.

```sh
npm install @forge-ecs/jobs
npm install @forge-ecs/jobs @forge-ecs/core
```

## Lifecycle

An order starts as `queued`. `claim` moves it to `claimed` and returns a token. `complete` moves it to `completed`; `cancel` moves it to `cancelled` or back to `queued` when requeue is true. `discard` cancels a queued order. Terminal records are retained only within the history limit.

## Headless example

```ts
import { Jobs } from '@forge-ecs/jobs';

const jobs = new Jobs<{ part: string }, string>();
const repair = jobs.enqueue({ part: 'antenna' });
const first = jobs.claim(repair, 'drone-a');

if (first) {
    jobs.cancel(first, true);
}

const replacement = jobs.claim(repair, 'drone-b');

if (replacement) {
    jobs.complete(replacement);
}

console.log(jobs.status(repair));
```

## Queue API

| API                                        | Behavior                                                                                                                                                          |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `new Jobs<T, WorkerId>(options?)`          | Creates an independent queue. `T` is the payload type; `WorkerId` defaults to `number` and can be `number \| string`. Invalid `historyLimit` throws `RangeError`. |
| `enqueue(data): number`                    | Adds a queued order and returns its numeric ID. The payload is retained by reference.                                                                             |
| `claim(jobId, workerId): JobToken \| null` | Claims a queued order for an available worker. Returns `null` if the order is absent or not queued, or the worker already holds a claim.                          |
| `isCurrent(token): boolean`                | Checks the original token object against the active claim.                                                                                                        |
| `complete(token): boolean`                 | Closes the claim as `completed`. Returns `false` for an invalid or stale token.                                                                                   |
| `cancel(token, requeue = false): boolean`  | Closes the claim as `cancelled`, or returns it to `queued` with `true`. Releases the worker. Returns `false` for an invalid token.                                |
| `discard(jobId): boolean`                  | Cancels an unclaimed queued order. Returns `false` for an absent or nonqueued order.                                                                              |
| `status(jobId): JobStatus \| undefined`    | Returns the current status, or `undefined` if the record is absent or has expired from history.                                                                   |
| `snapshot(): readonly JobSnapshot[]`       | Returns records in enqueue order with `id`, `data`, `status` and `workerId`. A closed claim retains its worker ID; a requeued order has `null`.                   |

## Types and token ownership

`JobWorkerId` is `number | string`. `JobToken<WorkerId>` contains `jobId`, `workerId` and `assignment`. Retain the frozen token returned by `claim`; equality is by object identity. Copies, tokens from other queues and tokens from earlier claims are rejected even when their fields match. `JobStatus` is `queued | claimed | completed | cancelled`. `JobSnapshot<T, WorkerId>` describes a snapshot record. `JobsOptions` has `historyLimit`, a nonnegative safe integer defaulting to `JOB_HISTORY_LIMIT` (64). Zero removes closed records immediately. Live orders are never evicted by the history limit.

## ForgeECS adapter

Import `createJobsEcs` from `@forge-ecs/jobs/ecs` and install `@forge-ecs/core@^0.5.0`. Create the adapter before `world.initialize()` so it can register its component and cleanup system. Provide a stable, unique `workerId(entity)` for the queue. Use adapter methods for its assignments and perform structural changes outside stable query callbacks.

```ts
import { createWorld } from '@forge-ecs/core';
import { Jobs } from '@forge-ecs/jobs';
import { createJobsEcs } from '@forge-ecs/jobs/ecs';

const world = createWorld();
const jobs = new Jobs<{ part: string }>();
const assignments = createJobsEcs(world, jobs, {
    workerId: (entity) => {
        return entity.id;
    },
});

world.initialize();

try {
    const job = jobs.enqueue({ part: 'antenna' });
    const first = world.newEntity();
    const token = assignments.claim(job, first);

    if (token) {
        first.destroy();
        const replacement = assignments.claim(job, world.newEntity());

        if (replacement) {
            assignments.complete(replacement);
        }
    }
} finally {
    world.dispose();
}
```

| API                                             | Behavior                                                                                                                                                                                                         |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createJobsEcs(world, queue, options): JobsEcs` | Connects one queue to a world. `JobsEcsOptions` requires `workerId` and accepts `requeueOnRemove` (default `true`).                                                                                              |
| `claim(jobId, entity): JobToken \| null`        | Claims for a live entity in that world. Returns `null` for a foreign or stale entity, a busy worker, an unavailable order or a disposed adapter.                                                                 |
| `complete(token): boolean`                      | Completes an assignment issued by this adapter and removes its entity marker. Returns `false` for an untracked or stale token.                                                                                   |
| `cancel(token, requeue?): boolean`              | Releases an adapter assignment. Explicit `true` requeues it; the default is `false`. Returns `false` for an untracked or stale token.                                                                            |
| `dispose(): void`                               | Releases only this adapter's tracked assignments. Safe to call repeatedly. Entity deletion and world disposal also release tracked claims, requeuing by default or cancelling when `requeueOnRemove` is `false`. |

The exported `JobsEcs<WorkerId>` and `JobsEcsOptions<WorkerId>` types describe the adapter. Cloned entities do not inherit claims. If a structural change is rejected, the adapter leaves the claim available for retry. Avoid closing adapter-owned tokens directly through the queue because the adapter also owns the entity marker.

## Run repository examples

The drone repair example reassigns a job when its entity is destroyed. The warehouse example selects queued orders by application-defined priority.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @forge-ecs/core build
corepack pnpm --filter @forge-ecs/jobs example
corepack pnpm --filter @forge-ecs/jobs test
```
