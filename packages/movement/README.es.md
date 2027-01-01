# @forge-ecs/movement

[Historial de cambios](CHANGELOG.es.md)

Componentes numéricos y sistemas composables de movimiento 2D para ForgeECS. Las coordenadas usan el plano XY y los ángulos de `Rotation.angle` están en radianes.

El movimiento libre y la orientación por velocidad solo se aplican a entidades con `FreeMovementTag`. Los ejecutores de rutas deben omitir esa etiqueta mientras controlan la posición. Se pueden registrar por separado `createPoseHistorySystem`, `createFreeMovementSystem` y `createVelocityOrientationSystem`, en ese orden.

La feature registra `Position`, `PreviousPosition`, `Rotation`, `PreviousRotation`, `Velocity` y `FreeMovementTag`. Los campos numéricos usan almacenamiento F32. Los sistemas no guardan estado global mutable. Un dt no positivo o no finito no cambia la pose actual. Una velocidad nula conserva el ángulo actual.

Los seis descriptores tienen stable IDs versionados y se incluyen en snapshots de `World.save()`. `World.load()` restaura los valores F32 y la propiedad del movimiento libre.

Consulta `examples/free-movement.ts` para ver un ejemplo headless ejecutable con dos mundos.
