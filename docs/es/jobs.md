# Encargos

<!--@include: ../../packages/jobs/README.es.md{2,}-->

## Encargos en Settlement

El despachador conserva un `JobToken` mientras el trabajador ejecuta un encargo. Si un bloqueo interrumpe una entrega, el trabajador conserva la carga. Al despejar la ruta, el despachador programa la devolución de la carga. Consulta [Inventario](inventory.md) y [Settlement](showcase/settlement.md).

## Selección de trabajo en el despachador

Obtén los encargos pendientes mediante `snapshot()`, filtra según las capacidades del trabajador y elige una prioridad en el código de la aplicación. Después llama a `claim()` y maneja `null`, ya que el encargo o el trabajador pueden estar ocupados. Conserva el token con la tarea activa. Si termina correctamente, llama a `complete(token)`. Para reintentar, usa `cancel(token, true)` y selecciona otro trabajador. Para un encargo pendiente que ya no se necesita, usa `discard(id)`.

La cola no reserva materiales ni ejecuta el trabajo. La aplicación debe liberar o devolver los recursos al finalizar la asignación. Con el adaptador ECS, completa y cancela las asignaciones mediante el adaptador para que también elimine el componente de la entidad.
