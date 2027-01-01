# Jobs

<!--@include: ../../packages/jobs/README.md{2,}-->

## Jobs in Settlement

The dispatcher holds a `JobToken` while a worker carries out an order. If a blocked route interrupts a delivery, the worker keeps the cargo. Opening the route allows the dispatcher to schedule a cargo return. See [Inventory](inventory.md) and [Settlement](showcase/settlement.md).
