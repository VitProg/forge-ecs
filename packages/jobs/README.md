# @forge-ecs/jobs

[English](https://forge-ecs.vikbite.eu/jobs) · [Русский](https://forge-ecs.vikbite.eu/ru/jobs) · [Español](https://forge-ecs.vikbite.eu/es/jobs)

Jobs tracks typed work orders and assigns each order to one worker. A worker can hold one assignment per queue. The application decides which orders and workers are eligible, what priorities mean, and how to handle the resources used by a job.

## Claim and reassign work

The root export runs without a browser or ForgeECS Core. It requires Node.js 22 or later. This example returns a repair order to the queue when the first drone loses contact.

To try a locally packed build in another project, install it with `npm install ./forge-ecs-jobs-0.1.1.tgz`. Install ForgeECS Core as well if you use the ECS adapter.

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
```

### Queue API

| API                               | Behavior                                                                                                                                       |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `new Jobs<T, WorkerId>(options?)` | Creates an independent queue. Payloads use `T`. Worker IDs are numbers by default and may also be strings.                                     |
| `enqueue(data)`                   | Stores the payload and returns the numeric ID of a queued order.                                                                               |
| `claim(jobId, workerId)`          | Returns a token for the assignment. Returns `null` if the order is missing or unavailable, or the worker already has a claim in this queue.    |
| `isCurrent(token)`                | Checks whether the token is the original object for a currently active assignment.                                                             |
| `complete(token)`                 | Closes the assignment with status `completed`. Returns `false` if the token is invalid.                                                        |
| `cancel(token, requeue = false)`  | Closes the assignment with status `cancelled`, or returns the order to `queued` if `requeue` is true. Returns `false` if the token is invalid. |
| `discard(jobId)`                  | Cancels a queued order. Returns `false` for missing orders and orders that have already left the queue.                                        |
| `status(jobId)`                   | Returns `queued`, `claimed`, `completed`, `cancelled`, or `undefined` if the order is absent from the queue and its history.                   |
| `snapshot()`                      | Lists known orders in enqueue order. Each record contains `id`, `data`, `status`, and `workerId`.                                              |

Retain the original token object for completion or cancellation. A copy, a token from another queue, and a token from a previous claim are invalid. Requeuing releases the worker and keeps the order's original position in the snapshot. Payloads are retained by reference. `historyLimit` accepts a nonnegative safe integer and defaults to `JOB_HISTORY_LIMIT` (64). A limit of 0 discards closed records immediately. Live orders are kept regardless of the history limit.

## Bind assignments to ForgeECS entities

`@forge-ecs/jobs/ecs` requires `@forge-ecs/core@^0.5.0`. Create the adapter before initializing the world. The adapter checks that an executor belongs to its world and releases its assignment when the entity is destroyed. It also releases tracked assignments on adapter or world disposal. Set `requeueOnRemove: false` to cancel those orders permanently.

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

const job = jobs.enqueue({ part: 'antenna' });
const worker = world.newEntity();
const token = assignments.claim(job, worker);

if (token) {
    assignments.complete(token);
}

world.dispose();
```

Supply a stable worker ID for each entity through `workerId`. The adapter's `claim(jobId, entity)` returns `null` for a stale or foreign entity, an unavailable order, a busy worker, or a disposed adapter. Use the adapter's `complete(token)` and `cancel(token, requeue?)` to close assignments it issued. Call these operations where ForgeECS allows structural changes, outside stable query callbacks. A cloned entity can take its own assignment.

`assignments.dispose()` releases only assignments tracked by that adapter. Outstanding orders are requeued by default. The queue is synchronous and in memory. Application code selects the next order, executes it, and decides when to retry or persist work.

## Run the examples

The drone repair example reassigns work after an entity is removed. The warehouse example selects queued work by priority in a headless process.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @forge-ecs/core build
corepack pnpm --filter @forge-ecs/jobs example
corepack pnpm --filter @forge-ecs/jobs test
```
