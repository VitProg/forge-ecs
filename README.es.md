# ForgeECS

[Historial de cambios](CHANGELOG.es.md)

Una biblioteca ECS tipada para TypeScript. ECS ayuda a organizar juegos y simulaciones como mundos de entidades, donde los componentes almacenan datos y los sistemas actualizan las entidades que cumplen una consulta. Este enfoque resulta útil en juegos con muchos objetos que interactúan, simulaciones y otras aplicaciones que necesitan separar con claridad los datos del comportamiento.

ForgeECS ofrece mundos, entidades, componentes, consultas, sistemas, features, eventos, estado y relaciones. Se ocupa de la lógica de la aplicación, mientras que la aplicación anfitriona controla el renderizado y el bucle principal. Por ejemplo, un juego hecho con PixiJS puede guardar la posición y la velocidad en ForgeECS, actualizarlas en un sistema y copiar las posiciones resultantes a los sprites de PixiJS desde su propio bucle de fotogramas. ForgeECS no incluye un adaptador para PixiJS.

**API 0.5.3** · ESM · declaraciones de TypeScript

[English](README.md) · [Русский](README.ru.md) · **Español**

- [Índice de documentación](docs/es/index.md)
- [Inicio rápido](docs/es/03-quick-start.md)
- [Consultas](docs/es/08-queries.md)
- [Arquitectura](docs/es/ARCHITECTURE.md)
- [Límites](docs/es/22-limits.md)
- [Benchmarks](docs/es/24-benchmarks.md)
- [Catálogo de ejemplos](docs/es/examples.md)
- [Plugin de ESLint](docs/es/eslint.md)

La modularización de Core en esta rama está completa en el checkpoint `abd9e0a`. La ejecución y selección de Query, las operaciones de component store, copy/clone de entidades, resources y la preparación/escritura/restauración de snapshots tienen límites separados. World conserva guards, el ciclo de vida de entidades y la coordinación de subsistemas. El punto de entrada público sigue siendo `src/index.ts`. La rama aún no se ha integrado en main y la versión publicada del paquete sigue siendo 0.5.3. Consulta la guía de [arquitectura](docs/es/ARCHITECTURE.md) para más detalles.

## Funcionalidades

- Mundos independientes y handles de entidad con comprobaciones de ciclo de vida
- Componentes como objetos y columnas numéricas TypedArray (`F32`, `F64`, `I32`, `U32`)
- Filtros de consulta tipados, recorridos por callback, guards estables e iteración `for...of`
- Recorridos que reciben la entidad y sus componentes sin lecturas repetidas
- Tags, componentes Multi, relaciones, consultas de grafos y búsqueda en anchura
- Ciclo de vida de sistemas, etapas y bootstrap de features
- Receptores de eventos independientes, estado tipado y notificaciones dirty
- Batch, clone, copy y snapshots JSON con schema IDs y codecs explícitos

## Descriptores y contexto runtime

`createFeature({...})` agrupa los hooks de configuración del mundo sin clases de feature. `createSystem({...})` puede crear un contexto tipado por registro para consultas en caché y datos runtime. `state({...})` describe datos simples y acciones tipadas, con un contexto runtime separado cuando hace falta. Los descriptores de estado requieren un `stableId` no vacío para asociar los datos guardados entre versiones.

## Paquetes

- `@forge-ecs/core` ofrece la biblioteca ECS tipada y sus declaraciones.
- `@forge-ecs/eslint-plugin` proporciona reglas ESLint para ForgeECS.
- `@forge-ecs/examples` ejecuta los programas de ejemplo.
- [ForgeECS DevTools](docs/es/devtools.md) añade un panel de Chrome y un adaptador de desarrollo con instalación gratuita desde GitHub Releases.
- [`@forge-ecs/utility-ai`](packages/utility-ai/README.es.md) añade selección tipada de acciones basada en utilidad.
- [`@forge-ecs/spatial`](packages/spatial/README.es.md) ofrece búsquedas 2D de entidades puntuales cercanas.
- [`@forge-ecs/ik`](packages/ik/README.es.md) ofrece un solver FABRIK 2D independiente con límites articulares.

Los siguientes paquetes están preparados en el repositorio como 0.1.0 y aún no se han publicado.

- [`@forge-ecs/goap`](packages/goap/README.es.md) — Planificación de acciones orientada a objetivos.
- [`@forge-ecs/grid`](packages/grid/README.es.md) — Ocupación y consultas de cuadrícula.
- [`@forge-ecs/inventory`](packages/inventory/README.es.md) — Inventario y reservas de recursos.
- [`@forge-ecs/jobs`](packages/jobs/README.es.md) — Colas y asignación de trabajos.
- [`@forge-ecs/path-finding`](packages/path-finding/README.es.md) — Búsqueda A* en grafos ponderados.

## Instalación

Instala el paquete principal:

```sh
pnpm add @forge-ecs/core
```

```sh
npm install @forge-ecs/core
```

Consulta la [guía de instalación](docs/es/02-installation.md) para configurar el entorno y TypeScript.

## Inicio rápido

```ts
import { all, component, createWorld } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Velocity = component(() => {
    return { x: 0, y: 0 };
});
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity);
ecs.systems.addUpdate((dt, world) => {
    world.query(all(Position, Velocity))
        .forEachStableEntityComponents((entity, p, v) => {
            p.x += v.x * dt;
            p.y += v.y * dt;
            console.log(entity.id, entity.gid);
        });
});
ecs.initialize();

ecs.newEntity()
    .ensure(Position)
    .set(Velocity, { x: 10, y: 2 });

ecs.update(0.5);
ecs.dispose();
```

El guard del callback estable impide cambios estructurales mientras se ejecuta el callback. Consulta el [contrato completo de consultas e iteración](docs/es/08-queries.md). Ejecuta la [suite ampliada de ejemplos](examples/README.es.md) con `pnpm examples`.

## Desarrollo

Los comandos de desarrollo y las pautas para contribuir están en [CONTRIBUTING.es.md](CONTRIBUTING.es.md). La implementación está en `src`, los ejemplos independientes en `examples` y la compilación genera `dist`. La [guía completa](docs/es/index.md) consta de 24 capítulos.

## Inspiración y autoría

ForgeECS se implementó de forma independiente en TypeScript y recibió inspiración de la arquitectura y la documentación de [StaticECS para C#](https://github.com/Felid-Force-Studios/StaticEcs). ForgeECS es un proyecto separado, no es un port de StaticECS ni contiene su código.

Licencia [MIT](LICENSE). Creado por [VitProg](https://github.com/VitProg).

## Mediciones

Los [benchmarks y recomendaciones de API](docs/es/24-benchmarks.md) describen la metodología y los resultados registrados. Las mediciones históricas conservan su entorno y sus marcas de tiempo originales, por lo que no deben interpretarse como mediciones nuevas de este repositorio independiente. La comparación con C# es opcional y su harness requiere obtener por separado, con autorización, el código fuente de StaticECS 2.2.9. Las comprobaciones habituales del paquete no requieren .NET ni Unity.
