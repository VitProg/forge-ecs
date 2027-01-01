# Inventory

Use inventory to hold supplies while a job is pending. Commit when a worker picks up cargo, or release when the job is cancelled before pickup.

<!--@include: ../../packages/inventory/README.md{5,}-->

## Examples

The crafting example consumes a group of resources. The cargo example transfers resources and handles cancellation.

<<< ../../packages/inventory/examples/crafting.ts

<<< ../../packages/inventory/examples/cargo.ts

See [Jobs](jobs.md) and [Settlement](showcase/settlement.md) for a larger workflow.
