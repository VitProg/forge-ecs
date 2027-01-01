# Arquitectura, límites y extensiones de ForgeECS

Vigente para la API **0.5.3**, 2027-01-01. Las ideas de StaticECS influyeron en la arquitectura.

## Estructura interna de módulos

La API publicada sigue en **0.5.3**. La modularización de Core en este repositorio es una refactorización interna y todavía no se ha publicado como una nueva versión del paquete. Los exports públicos siguen pasando por `src/index.ts`.

- Entity y Query están separados en `src/entity.ts`, `src/query.ts` y `src/query-types.ts`.
- `src/world.ts` sigue siendo el coordinador de World. Los contratos internos compartidos están en `src/world-internal.ts` y `src/world-types.ts`.
- El registro y las operaciones de almacenamiento de componentes se reparten entre `src/internal/world-store-registry.ts` y `src/internal/component-store.ts`. El almacenamiento Numeric y Multi permanece en `src/numeric.ts` y `src/multi.ts`.
- El recorrido del grafo, el índice y las operaciones de relations, la caché de queries y la compilación de filtros tienen módulos internos bajo `src/internal/`.
- `src/features.ts` es una fachada pública sobre `src/features/feature-registry.ts` y las fábricas y registries de `src/systems/`.
- `src/state.ts` es una fachada pública sobre los módulos de tipos, fábrica, handle, registry, sections y codec de `src/state/`.
- Los bucles de ejecución de queries entity/component, la selección de resultados, las operaciones terminales y los iterators lazy están en `src/internal/query-execution.ts` y `src/internal/query-selection.ts`.
- El registro y la ownership de recursos están en `src/internal/resources.ts`.
- Los flujos de copy y clone de entidades están en `src/internal/entity-copy.ts`.
- La preparación, escritura, validación del encabezado, serialización, flat codecs y los bucles de restauración de snapshots están en `src/internal/snapshot/`. World coordina safe points y ciclo de vida para reset, publicación de epoch, instalación y cleanup.

En el checkpoint `abd9e0a` pasaron la compilación, las comprobaciones de tipos públicos y de consumidores, y 161/161 pruebas runtime ordinarias. El benchmark benchdoraku siguió explícitamente excluido. Checkpoints anteriores incluyen 108 pruebas dirigidas en `182020c`, 43 pruebas del índice de relations en `d0de320` y 48 pruebas World/state/audit, además de comprobaciones de tipos y compilación, para la preparación de snapshots en `a931738`. La ejecución y selección de Query, component store, copy/clone, resources, preparación/escritura/restauración de snapshots y la política de borrado de target relations tienen límites separados. La modularización de Core en esta rama está completa. World conserva guards, ciclo de vida de entidades, wiring de subsistemas y commit/cleanup de snapshots. La rama aún no se ha integrado en main y la versión publicada sigue siendo 0.5.3. No se afirma una mejora de rendimiento por el mero traslado de código.

## Contratos principales

### Descriptors tipados

`component`, `multiComponent`, `numericComponent`, `tag`, `event`, `resource`, `relation` y `state` crean descriptors únicos. El nombre de la variable no es una clave de búsqueda. El lookup de runtime usa el propio descriptor y `stableId` identifica un esquema persistible. Declara los descriptors una vez y reutilízalos en todos los sistemas.

```ts
import { all, component, createWorld, none, tag } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Velocity = component(() => {
    return { x: 0, y: 0 };
});
const Dead = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity)
    .tag(Dead);
ecs.initialize();

const entity = ecs.newEntity();

entity.set(Position, { x: 1, y: 2 });
entity.set(Velocity, { x: 3, y: 4 });

ecs.query(all(Position, Velocity), none(Dead))
    .forEachComponents((p, v) => {
        p.x += v.x;
    });

ecs.dispose();
```

### World y Entity

`createWorld()` crea un contenedor independiente. `Entity` es un wrapper con ciclo de vida comprobado; `entity.gid` sirve como identificador para compartirlo entre sistemas y conservarlo más allá de ese ciclo. Las entidades de un mundo no se aceptan en otro.

### Filtros de Query y recorridos

Los filtros se construyen con `all`, `none`, `any`, `and`, `or`, `not`, `relatedTo`, `relatedFrom`, `reachableTo`, `reachableFrom`, `withTarget` y `withSource`.

`forEach` y `forEachComponents` normales usan un snapshot de candidatos. Antes del callback, vuelven a comprobar la existencia de la entidad y si todavía cumple los filtros. Las nuevas entidades no se añaden al recorrido actual. `forEachStable` y `forEachStableComponents` protegen sincrónicamente la composición estructural mientras dura el callback. `forEachColumns` pasa los IDs coincidentes y las columnas TypedArray de componentes numéricos.

`forEachEntityComponents((entity, position, velocity) => {})` pasa la entidad y los componentes como argumentos separados. La variante estable se llama `forEachStableEntityComponents`.

`query.iterate()` y `[Symbol.iterator]()` producen `Entity`. `query.iterateComponents()` produce un tuple readonly distinto `[Entity, ...mandatory component values]` por entidad. El iterador fija el snapshot de forma diferida en el primer `next()`. Antes de cada yield vuelve a comprobar la composición y `where`, y lee de nuevo los componentes. No establece un structural guard entre yields. `reset` y `load` invalidan una iteración iniciada; tras `dispose`, el siguiente `next()` falla. Salir antes de un `for...of` no deja un guard activo. El iterador crea objetos y tuples, así que no hay una medición de rendimiento independiente.

### Almacenamiento y ciclo de vida

Un `component` ordinario guarda un record de JavaScript. `numericComponent({ x: F32 })` define un layout explícito en `Float32Array`, `F64`, `I32` o `U32`. La API de Entity conserva el tipado; `forEachColumns` está pensado para bucles numéricos densos. TypedArray mantienen el comportamiento habitual de redondeo y desbordamiento. `ref` para datos numéricos puede crear una vista accessor, así que no equivale al acceso directo a columnas.

`read` proporciona un `Readonly<T>` superficial durante la compilación. No vuelve profundamente inmutables los valores anidados. No uses refs guardados tras eliminar el componente o la entidad. Para copiar datos anidados, define `clone`. `onAdd` y `onDelete` gestionan el ciclo de vida de recursos de runtime que pertenecen al componente.

### Sistemas, features y state

`createSystem` valida un callback sin estado, un objeto lifecycle o una definición de contexto por registro. El registry crea un runner privado para cada registro. `createCallOnceSystem` y `createEventSystem` describen trabajo de una sola ejecución y handlers de evento. Los sistemas se registran aparte mediante `ecs.systems`.

`createFeature` devuelve un descriptor de setup identificado por objeto, con hooks opcionales `registerTypes`, `registerState`, `registerServices` y `registerSystems`. Cada fase se ejecuta para todas las features antes de crear los contextos de sistema. `state({...})` crea un descriptor tipado con datos, acciones y contexto runtime opcional por mundo. Su handle ofrece `read`, setters tipados, `actions`, `changedEvent` y `resource`. El sobre del evento guarda el payload en `.value`; el evento de cambio de state contiene `.state` y `.dirty`.

Los objetos de ciclo de vida usan los métodos `init`, `update`, `destroy` y `handle`. El mundo es síncrono y no es seguro frente a cambios estructurales concurrentes.

### Events y relations

Los receivers de eventos tienen cursores independientes. `forEach` de un receiver fija el límite superior de lectura. El payload se comparte entre receptores, salvo que el descriptor defina `clone`. Relation admite vínculos directos e inversos, políticas de eliminación de targets y búsqueda de alcanzabilidad. Los recorridos de grafos admiten ciclos, pero no ofrecen un lenguaje general para patrones de grafo arbitrarios ni rutas ponderadas.

### Guardar y cargar

Los snapshots usan el esquema JSON versión 1. Para records planos sirve `flatCodec`; los valores anidados y los datos externos requieren un codec del usuario que valide `unknown`. Solo se guardan esquemas registrados de components, tags, Multi, relations, state y recursos owned. Los events, sistemas y handles externos de gráficos o física no forman parte del snapshot.

Ejecuta `save`, `load`, `reset` y `dispose` en safe points, fuera de queries, callbacks del ciclo de vida, lectura de events y dispatch de state. Los datos de entrada se validan antes de limpiar las entidades antiguas. Si falla el ciclo de vida durante la aplicación, no se garantiza un rollback completo del mundo anterior.

## Extensiones de API

- La caché preparada de Query reutiliza el snapshot coincidente hasta que haya una mutación estructural. `where` se calcula con datos vigentes en cada recorrido.
- Los filtros lógicos, métodos terminales de Query, operaciones batch de entidades, clone/copy, filtros de relation y BFS están disponibles mediante API tipada.
- El almacenamiento numérico y los callbacks de columnas ofrecen una ruta independiente para kernels numéricos.
- Las declaraciones Strict TypeScript y los ejemplos headless independientes permiten comprobar contratos sin depender de un host externo.

## Límites

| Área                  | Contrato actual                                                                          |
| --------------------- | ---------------------------------------------------------------------------------------- |
| Threads y jobs        | World es síncrono; no admite mutaciones concurrentes                                     |
| Tracking              | No hay seguimiento automático Added/Changed/Mut de componentes                           |
| Enable/disable        | No hay un mecanismo separado para activar/desactivar entidades o componentes             |
| Particiones de Entity | No hay clusters, chunks ni worlds con streaming                                          |
| Almacenamiento        | JavaScript GC, asignaciones de objetos/vistas y TypedArray tienen costes propios         |
| Grafo                 | No hay rutas ponderadas ni patrones arbitrarios de grafo                                 |
| Persistencia          | No hay migraciones de esquema, guardado en streaming ni una transacción completa de load |
| Integraciones host    | Renderer, física, UI y slots de archivos corresponden a la aplicación                    |

## Rendimiento y guía

Los resultados actuales, las comparaciones y las recomendaciones están en la [sección de benchmarks](24-benchmarks.md). Corresponden a las versiones y workloads indicados, no al tiempo de frame de una aplicación cualquiera.

Los ejemplos ejecutables y las firmas están en la [guía completa](index.md).
