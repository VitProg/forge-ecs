# Inventory

Reserva suministros mientras una tarea espera. Confirma la reserva al recoger la carga o libérala si se cancela antes de recogerla.

<!--@include: ../../packages/inventory/README.es.md{5,}-->

## Ejemplos

El ejemplo de fabricación consume un grupo de recursos. El de carga transfiere recursos y gestiona cancelaciones.

<<< ../../packages/inventory/examples/crafting.ts

<<< ../../packages/inventory/examples/cargo.ts

Consulta [Jobs](jobs.md) y [Settlement](showcase/settlement.md).
