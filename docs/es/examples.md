# Ejemplos ejecutables

Estos 17 programas TypeScript independientes sirven como guías ejecutables para los flujos habituales de ForgeECS. Cada programa registra sus propios tipos, crea y libera su mundo cuando corresponde y usa comprobaciones en tiempo de ejecución para hacer observable el resultado esperado o el contrato de seguridad. Muestran el comportamiento de la biblioteca sin añadir dependencias de renderizado, física ni motores anfitriones.

Ejecuta el conjunto completo desde la raíz del repositorio con `pnpm examples`. Para ejecutar un programa concreto, compila primero con `pnpm build` y después inicia su JavaScript compilado, por ejemplo `node dist/examples/queries.js`. Los enlaces siguientes llevan al código fuente.

## Programas

### `basics.ts` — mundos, entidades e identidad

Presenta `createWorld`, `component`, la creación de entidades, `EntityGID`, `resolve`, la destrucción y la reutilización de slots. Las comprobaciones confirman que un GID guardado resuelve a su entidad activa, que un reemplazo puede reutilizar un slot con una identidad nueva y que una referencia obsoleta deja de estar viva. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/basics.ts).

### `components-tags.ts` — componentes objeto y numéricos, tags

Muestra componentes objeto ordinarios, un componente numérico, `tag`, `setTag`, `hasAll`, `read` y `ref`. Verifica la mutación mediante una referencia, la presencia de un tag sin payload y el comportamiento de las búsquedas opcionales de componentes. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/components-tags.ts).

### `queries.ts` — filtros y recorridos de consultas

Combina `all`, `any`, `none`, `not`, `or` y `where` con operaciones terminales y recorridos por callback o iterador. Comprueba qué entidades coinciden y muestra que un recorrido estable rechaza cambios estructurales, mientras que las lecturas y actualizaciones de campos permitidas conservan el contrato de la consulta. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/queries.ts).

### `numeric-columns.ts` — almacenamiento numérico y columnas directas

Usa `numericComponent`, `F32` e `I32`, y luego lee valores mediante `ref` y el callback `forEachColumns` de una consulta. Comprueba los valores de las columnas y los IDs de entidad, y confirma que se rechaza una escritura numérica fuera de rango en vez de alterar los datos silenciosamente. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/numeric-columns.ts).

### `batch-copy.ts` — operaciones por lotes, copia y clonación

Demuestra `setMany`, `addMany`, `copyFrom`, `clone` y operaciones por lotes de consultas para componentes ordinarios y un tag. Las comprobaciones comparan los datos copiados y clonados y verifican que las entidades resultantes coinciden con los filtros previstos. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/batch-copy.ts).

### `multi.ts` — registros repetidos de componentes

Registra un `multiComponent`, añade varios registros y prueba la eliminación ordenada y no ordenada. Las comprobaciones verifican la longitud activa y los valores conservados, y confirman que los índices inválidos se rechazan sin alterar inesperadamente la colección. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/multi.ts).

### `movement.ts` — un sistema de actualización pequeño

Crea componentes de posición y velocidad, excluye entidades con el tag `Dead` mediante `none` y actualiza las entidades coincidentes en un sistema `addUpdate`. Ejecuta la actualización del host y comprueba la posición resultante, mientras que una entidad excluida permanece intacta. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/movement.ts).

### `relations-graphs.ts` — consultas y recorridos de grafos

Construye un grafo con una `relation` de varios destinos y usa búsquedas inversas, filtros de destino, alcance y búsqueda en anchura. Comprueba los nodos alcanzables y una ruta más corta, y muestra cómo la eliminación de un destino aplica la política configurada de limpieza de relaciones. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/relations-graphs.ts).

### `resources.ts` — recursos propios y prestados

Registra recursos con callbacks de ciclo de vida y muestra valores propios, aliases prestados, reemplazo, eliminación y reset del mundo. Los contadores confirman que ForgeECS limpia los valores de su propiedad, mientras que el servicio prestado del host permanece bajo la responsabilidad del host. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/resources.ts).

### `events.ts` — receptores de eventos independientes

Envía eventos tipados a varios receptores registrados en momentos distintos. Los totales esperados confirman que cada receptor mantiene su propio cursor y que un receptor tardío observa los eventos enviados después de registrarse. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/events.ts).

### `systems.ts` — ciclo de vida, etapas y programación

Usa factories de sistemas y el gestor para mostrar la inicialización, etapas controladas por el host, el orden y las tareas limitadas por frecuencia. Las comprobaciones registran el orden de callbacks y la cantidad de actualizaciones, haciendo visible el comportamiento sin un motor anfitrión. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/systems.ts).

### `features.ts` — bootstrap de features

Define una implementación de `FeatureBase` que registra un componente y un sistema de una sola ejecución durante el bootstrap. Comprueba que concluyen las fases compartidas de registro y que el sistema crea la entidad esperada exactamente una vez. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/features.ts).

### `state-events.ts` — estado tipado y notificaciones de cambios

Combina `StateBase`, acceso a estado tipado, máscaras dirty, `changedEvent` y receptores de eventos. Las comprobaciones confirman que un setter de dominio cambia el valor, marca el estado previsto y produce una notificación que puede leer un receptor. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/state-events.ts).

### `detailed-state.ts` — cambios detallados de colecciones

Implementa la captura detallada con `StateBase` y `DetailedChangeBatch`, y después envía un evento tipado para un lote separado de cambios de colección. Las comprobaciones verifican las entradas capturadas y que una captura posterior no repite cambios ya consumidos. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/detailed-state.ts).

### `destruction.ts` — limpieza al destruir entidades y recargar

Combina hooks de ciclo de vida, un `multiComponent`, relaciones y recarga de snapshots. Los contadores y las comprobaciones verifican que la eliminación de entidades y el reemplazo del contenido del mundo ejecutan la limpieza prevista y dejan las entidades y relaciones recargadas en un estado coherente. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/destruction.ts).

### `snapshots.ts` — esquemas estables y codecs GID

Define un componente con `stableId` y un codec personalizado que serializa una referencia a entidad mediante `encodeGid` y `decodeGid`. Comprueba la identidad tras la ida y vuelta y rechaza datos de snapshot mal formados antes de crear referencias inválidas. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/snapshots.ts).

### `contracts.ts` — errores de seguridad esperados

Prueba accesos a componentes inválidos, anidamiento de consultas y guards de mutación estructural. Cada caso negativo tiene una comprobación explícita, así que el programa solo termina correctamente cuando la biblioteca rechaza la operación según el comportamiento de seguridad documentado. [Ver el código fuente](https://github.com/VitProg/forge-ecs/blob/main/examples/contracts.ts).
