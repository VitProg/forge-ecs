# Inventory

<!--@include: ../../packages/inventory/README.md{2,}-->

## Cargo in Settlement

Reservations hold supplies until pickup. Pickup commits the reservation to the cargo carried by the worker. Cancelling an order before pickup releases its reservation. If the route is blocked after pickup, the worker keeps the cargo until it can be returned. See [Jobs](jobs.md) and [Settlement](showcase/settlement.md).
