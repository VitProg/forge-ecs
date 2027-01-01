# Changelog

## Sin publicar

- Se añaden al workspace [GOAP](https://forge-ecs.vikbite.eu/es/goap), [búsqueda de rutas](https://forge-ecs.vikbite.eu/es/path-finding), [encargos](https://forge-ecs.vikbite.eu/es/jobs), [inventario](https://forge-ecs.vikbite.eu/es/inventory) y [cuadrícula](https://forge-ecs.vikbite.eu/es/grid). Cada paquete incluye sus propios ejemplos y pruebas.
- GOAP planifica acciones a partir de hechos y las entrega a la aplicación para su ejecución. La búsqueda de rutas explora grafos ponderados con un presupuesto configurable de expansiones.
- Los encargos coordinan asignaciones, el inventario reserva y transfiere cantidades y la cuadrícula proporciona geometría discreta y ocupación atómica de celdas.

## 0.5.4 — 2027-01-01

- Se ha añadido el formateador opcional `toString(value)` a los descriptores para las herramientas de diagnóstico. El nombre y la presentación se definen junto al componente, sin acoplar Core a un inspector concreto.
- Se han separado entidades, consultas, almacenamiento, relaciones, estados, registro de sistemas y snapshots en módulos internos, conservando el punto de entrada público y el comportamiento.
- Se han incorporado al workspace los fuentes publicados de Movement, Path Following, Crowd y Spatial 0.2.0, con sus ejemplos y comprobaciones de CI.
- Se han añadido borradores de publicación en tres idiomas, actualización de versiones y dependencias y reanudación tras un fallo.

## 0.5.2

- Añadió las API acotadas `World.scanEntities` y `World.scanRelations` para herramientas de inspección de solo lectura. Los cursores de relaciones son opacos, de un solo uso y se validan frente al mundo, descriptor, entidad, dirección y versión estructural ([db59b20](https://github.com/VitProg/forge-ecs/commit/db59b20)).
- Expuso `World.entityEpoch` y `World.isDisposed` para validar el ciclo de vida.
- Añadió notificaciones opcionales `EventBus.observe` sobre intentos de envío, finalización y errores, incluidos los envíos sin receptores. Los observadores no retienen la cola de eventos de juego.
- Añadió notificaciones `CoreState.observeDispatch` para lotes capturados, confirmación y rollback. Los errores de callbacks de diagnóstico quedan aislados del dispatch del estado de juego.
- Documentó el adaptador opcional ForgeECS DevTools y la extensión de Chrome, con guards de desarrollo, limpieza HMR y exclusión de producción ([2cfb218](https://github.com/VitProg/forge-ecs/commit/2cfb218)).

Estas API no dependen del paquete DevTools. La observación del dispatch no reconstruye cada asignación de estado. El profiling sigue siendo explícito y síncrono.

## 0.5.0

- Sustituyó las declaraciones de sistemas y features basadas en clases por fábricas funcionales y hooks de registro vinculados al mundo ([907aa38](https://github.com/VitProg/forge-ecs/commit/907aa38)).

## 0.4.1

- Mejoró los metadatos publicados del paquete con una descripción en inglés y palabras clave de descubrimiento ([f3d0c66](https://github.com/VitProg/forge-ecs/commit/f3d0c66)).

## 0.4.0

- Preparó `@forge-ecs/core` como paquete independiente, separado de los plugins opcionales y de los ejemplos ejecutables ([09d6c63](https://github.com/VitProg/forge-ecs/commit/09d6c63)).
- Permitió que los descriptores `state()` usen un constructor o una fábrica, manteniendo aisladas las instancias de cada descriptor ([aeae425](https://github.com/VitProg/forge-ecs/commit/aeae425)).
