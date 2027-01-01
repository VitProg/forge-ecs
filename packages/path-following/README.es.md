# @forge-ecs/path-following

[Historial de cambios](CHANGELOG.es.md)

Rutas preparadas de segmentos rectos y arcos circulares con ejecución ECS por distancia. `preparePath` copia y congela la geometría, de modo que una ruta preparada se puede compartir entre entidades y mundos.

Los ángulos usan radianes en el plano XY. El barrido del arco puede ser positivo o negativo. Los segmentos consecutivos deben coincidir dentro de una tolerancia relativa. `samplePath` limita la distancia y devuelve la posición con una tangente unitaria hacia delante.

`PathFollowing` almacena la ruta, el progreso, la velocidad, el límite de distancia por actualización, la pausa y el estado de llegada. `followPath` asigna o reemplaza la ruta y reinicia el progreso. `pausePathFollowing` y `resumePathFollowing` conservan el progreso. `setPathDistanceLimit` cambia el límite de cada actualización. El ejecutor consume varios segmentos en una actualización y aplica el mínimo entre `speed * dt`, el límite y la distancia restante. `PathArrivalEvent` se emite una vez por cada asignación. Una ruta vacía o de longitud cero conserva la pose y notifica la llegada en la siguiente actualización con dt positivo.

`PathFollowing` y `PathMovementTag` tienen stable IDs versionados. El snapshot guarda geometría lógica de líneas/arcos y el estado de movimiento. Un límite ilimitado se codifica como `null` porque JSON no conserva `Infinity`. Al cargar se valida el contenido y se usa `preparePath` para reconstruir geometría inmutable con su longitud calculada. Una ruta ya completada permanece completada y no vuelve a emitir llegada. Los datos inválidos se rechazan antes de reiniciar el mundo actual.

La feature de rutas registra únicamente `PathFollowing` y `PathMovementTag`. Registra `createMovementFeature` por separado porque el ejecutor usa `Position` y `Rotation`. `followPath` elimina `FreeMovementTag` antes de reclamar la propiedad de la ruta. No coloques manualmente ambas etiquetas de propiedad. Para un pipeline personalizado, registra `createPathMovementGuardSystem` antes de ambos ejecutores.

Consulta `examples/path-following.ts` para ver un ejemplo ejecutable de línea y arco con pausa y reanudación.
