# Jobs

<!--@include: ../../packages/jobs/README.md{2,}-->

## Jobs in Settlement

The dispatcher holds a `JobToken` while a worker carries out an order. If a blocked route interrupts a delivery, the worker keeps the cargo. Opening the route allows the dispatcher to schedule a cargo return. See [Inventory](inventory.md) and [Settlement](showcase/settlement.md).

## Choosing work in a dispatcher

Read `snapshot()` for queued orders, filter by the worker's capabilities and choose a priority in application code. Call `claim()` after checking eligibility and handle `null` because the worker or order may already be assigned. Keep the token with the running task. When work succeeds, call `complete(token)`. To retry, call `cancel(token, true)` and select a worker again. Use `discard(id)` for a queued order that is no longer needed.

The queue does not reserve materials or execute work. Release or return resources in the application when an assignment ends. With the ECS adapter, complete and cancel assignments through the adapter so its entity marker is removed as well.
