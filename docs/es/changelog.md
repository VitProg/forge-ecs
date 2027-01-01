# Historial de cambios

Versiones publicadas de los paquetes. Las notas se recopilan de sus respectivos changelogs; DevTools se mantiene en un repositorio separado.

## Core — [@forge-ecs/core](index.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/CHANGELOG.es.md)

### 0.5.4 — 2027-01-01

- Se ha añadido el formateador opcional `toString(value)` a los descriptores para las herramientas de diagnóstico. El nombre y la presentación se definen junto al componente, sin acoplar Core a un inspector concreto.
- Se han separado entidades, consultas, almacenamiento, relaciones, estados, registro de sistemas y snapshots en módulos internos, conservando el punto de entrada público y el comportamiento.
- Se han incorporado al workspace los fuentes publicados de Movement, Path Following, Crowd y Spatial 0.2.0, con sus ejemplos y comprobaciones de CI.
- Se han añadido borradores de publicación en tres idiomas, actualización de versiones y dependencias y reanudación tras un fallo.

### 0.5.2

- Añadió las API acotadas `World.scanEntities` y `World.scanRelations` para herramientas de inspección de solo lectura. Los cursores de relaciones son opacos, de un solo uso y se validan frente al mundo, descriptor, entidad, dirección y versión estructural ([db59b20](https://github.com/VitProg/forge-ecs/commit/db59b20)).
- Expuso `World.entityEpoch` y `World.isDisposed` para validar el ciclo de vida.
- Añadió notificaciones opcionales `EventBus.observe` sobre intentos de envío, finalización y errores, incluidos los envíos sin receptores. Los observadores no retienen la cola de eventos de juego.
- Añadió notificaciones `CoreState.observeDispatch` para lotes capturados, confirmación y rollback. Los errores de callbacks de diagnóstico quedan aislados del dispatch del estado de juego.
- Documentó el adaptador opcional ForgeECS DevTools y la extensión de Chrome, con guards de desarrollo, limpieza HMR y exclusión de producción ([2cfb218](https://github.com/VitProg/forge-ecs/commit/2cfb218)).

Estas API no dependen del paquete DevTools. La observación del dispatch no reconstruye cada asignación de estado. El profiling sigue siendo explícito y síncrono.

### 0.5.0

- Sustituyó las declaraciones de sistemas y features basadas en clases por fábricas funcionales y hooks de registro vinculados al mundo ([907aa38](https://github.com/VitProg/forge-ecs/commit/907aa38)).

### 0.4.1

- Mejoró los metadatos publicados del paquete con una descripción en inglés y palabras clave de descubrimiento ([f3d0c66](https://github.com/VitProg/forge-ecs/commit/f3d0c66)).

### 0.4.0

- Preparó `@forge-ecs/core` como paquete independiente, separado de los plugins opcionales y de los ejemplos ejecutables ([09d6c63](https://github.com/VitProg/forge-ecs/commit/09d6c63)).
- Permitió que los descriptores `state()` usen un constructor o una fábrica, manteniendo aisladas las instancias de cada descriptor ([aeae425](https://github.com/VitProg/forge-ecs/commit/aeae425)).

## crowd — [@forge-ecs/crowd](crowd.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/crowd/CHANGELOG.es.md)

### 0.1.0

- Añadió un resolvedor de multitudes vinculado al mundo, con comprobaciones locales de movimiento barrido, restricciones de pasillo y decisiones estables sobre el lado de paso. Se apoya en el índice espacial ([1f8d60e](https://github.com/VitProg/forge-ecs/commit/1f8d60e), [f937ceb](https://github.com/VitProg/forge-ecs/commit/f937ceb)).
- Añadió un observador opcional de progreso por GID exacto que informa de la falta sostenida de desplazamiento real sin elegir el comportamiento de recuperación ([54734e8](https://github.com/VitProg/forge-ecs/commit/54734e8)).

## eslint-plugin — [@forge-ecs/eslint-plugin](eslint.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/eslint-plugin/CHANGELOG.es.md)

### 0.1.1

- Mejoró los metadatos del paquete npm con una descripción en inglés y palabras clave de descubrimiento ([f3d0c66](https://github.com/VitProg/forge-ecs/commit/f3d0c66)).

### 0.1.0

- Añadió un plugin de configuración plana para ESLint 10 con reglas sobre nombres de descriptores, mutaciones estructurales en consultas estables, reinicio de mundos dentro de callbacks de consulta y callbacks asíncronos ([478dd3d](https://github.com/VitProg/forge-ecs/commit/478dd3d)).

## ik — [@forge-ecs/ik](ik.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/ik/CHANGELOG.es.md)

### 0.1.0

- Añadió una cadena 2D de cinemática inversa de tamaño fijo con resolución al estilo FABRIK y restricciones, sin dependencia de ForgeECS ni de renderizado en ejecución ([907aa38](https://github.com/VitProg/forge-ecs/commit/907aa38)).

## movement — [@forge-ecs/movement](movement.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/movement/CHANGELOG.es.md)

### 0.1.0

- Añadió descriptores numéricos 2D compartidos para posición, historial, rotación y velocidad, además de sistemas opcionales de movimiento libre y orientación por velocidad ([93e0f24](https://github.com/VitProg/forge-ecs/commit/93e0f24), [1f8d60e](https://github.com/VitProg/forge-ecs/commit/1f8d60e)).

## path-following — [@forge-ecs/path-following](path-following.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/path-following/CHANGELOG.es.md)

### 0.1.1

- Exportó `advancePath(world, entity, dtSeconds, allowedDistance?)` para que un sistema de juego pueda avanzar directamente una entidad controlada por ruta. El presupuesto opcional por llamada también queda limitado por `maxDistancePerUpdate` de la entidad; el sistema normal delega en el mismo helper.

### 0.1.0

- Añadió rutas validadas e inmutables de línea y arco circular, muestreo por distancia, un componente ECS de seguimiento, pausa y reanudación, límites de movimiento, eventos de llegada y una protección frente a la gestión simultánea por movimiento libre ([1f8d60e](https://github.com/VitProg/forge-ecs/commit/1f8d60e)).

## pixi — [@forge-ecs/pixi](pixi.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/CHANGELOG.es.md)

### 0.2.1

- Se exponen contextos de renderizado y opciones de renderer y focusBounds para DevTools.

### 0.2.0

- Añade una política opcional de selección por tap con umbral de movimiento compartido en píxeles CSS, comprobación del mismo pointer y supresión tras arrastrar, cancelar o soltar fuera del root. Se conserva `pointerdown` como comportamiento predeterminado.
- Añade `PixiSelectionClearRequest` para un objetivo de fondo interactivo configurado explícitamente. El estado de selección sigue siendo responsabilidad de la aplicación.
- Exporta el helper puro de gestos mediante `@forge-ecs/pixi/pointer-selection` para reutilizarlo entre adaptadores.

### 0.1.0

- Añadió fábricas visuales de PixiJS 8 propiedad de las entidades, con sincronización de transformaciones y visibilidad, eventos de selección con el puntero y limpieza al eliminar componentes o entidades, reiniciar o liberar el mundo ([13a025b](https://github.com/VitProg/forge-ecs/commit/13a025b)).
- Añadió clonación visual lógica y rehidratación explícita de guardado y carga. Las raíces y los listeners de Pixi siguen siendo datos de ejecución ([cb948ad](https://github.com/VitProg/forge-ecs/commit/cb948ad), [cb45f53](https://github.com/VitProg/forge-ecs/commit/cb45f53)).

## pixi-3d — [@forge-ecs/pixi-3d](pixi-3d.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/CHANGELOG.es.md)

### 0.2.2 — 2027-01-01

- Se añade un controlador de resaltado que se crea al inspeccionar mallas e instancias de lote. El contorno cian y sus capas exteriores suaves respetan la profundidad de la escena.
- El controlador está disponible en los contextos y mediante `createPixi3DInspectionHighlight(parent)` para renderizadores propios. Sigue las matrices actuales y libera los recursos de diagnóstico al terminar la inspección.
- Se conservan los materiales y la geometría compartida de la aplicación. Los destinos planos, deformados, billboard, con cizallamiento o transparentes no compatibles mantienen el resaltado de límites.
- Se actualizan las guías de instalación y API en inglés, ruso y español.

### 0.2.1

- Se exponen contextos de renderizado y opciones de renderer y focusBounds para DevTools.
- Las concesiones de slots batch ofrecen `setGeometry(geometry, owner?)` y `readSnapshot(owner?)`. La instantánea copia la matriz local y la visibilidad. La geometría solo se conoce si se estableció mediante la concesión. Una concesión obsoleta o un propietario incorrecto no puede leer ni modificar el slot.

### 0.2.0

- Añade la política compartida opcional de selección por tap para roots 3D directos. Comprueba el mismo pointer y el umbral de movimiento en píxeles CSS, y suprime la selección tras arrastrar, cancelar o soltar fuera del root. `pointerdown` sigue siendo el valor predeterminado.
- Añade `Pixi3DSelectionClearRequest` para un objetivo 3D interactivo de fondo configurado explícitamente. El estado de selección sigue siendo responsabilidad de la aplicación.
- Añade la dependencia `@forge-ecs/pixi` `^0.2.1` para reutilizar `@forge-ecs/pixi/pointer-selection`.

### 0.1.0

- Añadió fábricas tipadas de vistas PixiJS 3D para `Container3D` y `Mesh3D`, enlaces directos a componentes, mapeo lógico de XY a XZ del mundo e interpolación de poses ([1f8d60e](https://github.com/VitProg/forge-ecs/commit/1f8d60e), [cb948ad](https://github.com/VitProg/forge-ecs/commit/cb948ad)).
- Añadió eventos de selección con GID exacto, limpieza de raíces propiedad de entidades, referencias de ejecución seguras al clonar y leases de slots por entidad ([cb948ad](https://github.com/VitProg/forge-ecs/commit/cb948ad)).

## spatial — [@forge-ecs/spatial](spatial.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/spatial/CHANGELOG.es.md)

### 0.2.0

- Añadió sincronización por lotes desde columnas de componentes numéricos y conserva la precisión de almacenamiento configurada, F32 o F64 ([99f97c9](https://github.com/VitProg/forge-ecs/commit/99f97c9)).

### 0.1.0

- Añadió un índice tipado de cuadrícula uniforme 2D con consultas de radio y de vecino más cercano, buffers reutilizables de candidatos propiedad del llamador y actualizaciones incrementales de entidades ([95eae30](https://github.com/VitProg/forge-ecs/commit/95eae30)).

## utility-ai — [@forge-ecs/utility-ai](utility-ai.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/utility-ai/CHANGELOG.es.md)

### 0.2.0

- Alineó Utility AI con la API funcional de ForgeECS Core y proporcionó un contexto de acción vinculado a la entidad para leer componentes del agente ([c491fa2](https://github.com/VitProg/forge-ecs/commit/c491fa2), [907aa38](https://github.com/VitProg/forge-ecs/commit/907aa38)).

### 0.1.0

- Añadió dominios de utilidad tipados, canales de decisión independientes, puntuación de acciones y callbacks de ciclo de vida, con estado mutable aislado por activación del agente ([5cd6d73](https://github.com/VitProg/forge-ecs/commit/5cd6d73), [bf44a03](https://github.com/VitProg/forge-ecs/commit/bf44a03)).

## Runnable examples — [@forge-ecs/examples](examples.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/examples/CHANGELOG.es.md)

### 0.2.0

- Actualizó los ejemplos ejecutables empaquetados para las API funcionales de sistemas y features de Core ([907aa38](https://github.com/VitProg/forge-ecs/commit/907aa38)).

### 0.1.0

- Añadió el paquete independiente `@forge-ecs/examples` y su CLI para enumerar y ejecutar los programas incluidos ([09d6c63](https://github.com/VitProg/forge-ecs/commit/09d6c63)).

## DevTools — [@forge-ecs/devtools](devtools.md)

[Changelog](https://github.com/VitProg/forge-ecs-devtools/blob/main/CHANGELOG.es.md)

### 0.2.0

- Cambio incompatible: los nombres de entidades proceden de los metadatos de componentes; se elimina la opción de mundo `entityLabel`. Traslade el formato a los metadatos `toString` del componente.

- Las listas compactas de entidades y consultas se ajustan a paneles estrechos, con navegación por teclado y nombres completos en las ayudas.
- Se añade un visor JSON con resaltado, nodos plegables y conservación de las rutas abiertas al actualizar.
- El estado de la captura permanece estable durante la actualización automática; la hora se muestra en una ayuda.
- El adaptador opcional de Pixi añade contornos 3D con prueba de profundidad y un halo suave; los destinos no compatibles conservan el resaltado de límites.

### 0.1.3

- Se añaden el inspector Scene y la inspección opcional de PixiJS 2D/3D y batch mediante `@forge-ecs/devtools-pixi` 0.1.0.
- Se añaden selección, resaltado, encuadre explícito y navegación entre entidades y escena con sesiones limitadas.
- Los metadatos, las transformaciones y los valores capturados se muestran como campos. Mejoran los inspectores anidados, las listas y las barras de herramientas.
- Se añade desplazamiento de pestañas con el ratón, indicadores de desbordamiento y navegación por teclado. Las secciones abiertas se conservan al actualizar.

### 0.1.2

- Se añaden paneles adaptables, filtros de descriptores con búsqueda, secciones persistentes y guías traducidas.
- Mejoran la navegación de entidades y catálogos, la paginación y la accesibilidad.

### 0.1.1

- Se renueva el aspecto con temas claro y oscuro al estilo de Chrome DevTools.
- El modo system sigue el tema de DevTools y la vista independiente utiliza el del sistema operativo.
- Los menús desplegables se conservan durante las actualizaciones automáticas.

### 0.1.0

- Primera versión del adaptador y del panel de Chrome para entidades, consultas, recursos, estados, eventos y sistemas.

## DevTools Pixi — [@forge-ecs/devtools-pixi](devtools.md)

[Changelog](https://github.com/VitProg/forge-ecs-devtools/blob/main/packages/devtools-pixi/CHANGELOG.es.md)

### 0.2.0 — 2027-01-01

- Se añaden contornos 3D con prueba de profundidad y un halo cian suave para mallas compatibles y posiciones batch válidas mediante `@forge-ecs/pixi-3d` 0.2.2. Los demás destinos conservan el resaltado de límites.
- Los recursos de resaltado se crean solo durante la inspección y se liberan con su sesión, incluso tras la creación asíncrona o la invalidación del destino. Las mallas auxiliares quedan fuera del árbol y de la selección.
- Se mantienen las entradas opcionales para 2D y 3D sin incorporar un motor 3D a aplicaciones 2D ni instrumentación a las compilaciones de producción.
- Cambio incompatible: se requiere el adaptador base `@forge-ecs/devtools` ^0.2.0. Se elimina la opción heredada de mundo `entityLabel`; traslade los nombres personalizados a los metadatos `toString` del componente.

El panel Chrome se distribuye con DevTools 0.2.0. Esta versión no publica core.
