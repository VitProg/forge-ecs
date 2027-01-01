# ForgeECS

[Changelog](CHANGELOG.md)

A typed entity-component-system library for TypeScript. ECS helps organize games and simulations as worlds of entities, where components hold data and systems update the entities that match a query. This structure is useful for games with many interacting objects, simulations, and other applications that need clear boundaries between data and behavior.

ForgeECS provides worlds, entities, components, queries, systems, features, events, state, and relations. It handles application logic while your host application remains in control of rendering and the main loop. For example, a PixiJS game can keep position and velocity in ForgeECS, update them in a system, and copy the resulting positions to PixiJS sprites in its own frame loop. ForgeECS does not include a PixiJS adapter.

**API 0.5.3** · ESM · TypeScript declarations

**English** · [Русский](README.ru.md) · [Español](README.es.md)

- [Documentation contents](docs/en/index.md)
- [Quick start](docs/en/03-quick-start.md)
- [Queries](docs/en/08-queries.md)
- [Architecture](docs/en/ARCHITECTURE.md)
- [Limits](docs/en/22-limits.md)
- [Benchmarks](docs/en/24-benchmarks.md)
- [Runnable examples](docs/en/examples.md)
- [ESLint plugin](docs/en/eslint.md)

The Core modularization on this branch is complete at checkpoint `abd9e0a`. Query execution and selection, component-store operations, entity copy/clone, resources, and snapshot preparation/write/restore have extracted boundaries. World retains guards, entity lifecycle, and subsystem coordination. The public entry point remains `src/index.ts`. The branch has not been merged into main, and the published package remains 0.5.3. See the [architecture guide](docs/en/ARCHITECTURE.md) for details.

## Features

- Independent worlds and entity handles with lifetime checks
- Object components and numeric TypedArray columns (`F32`, `F64`, `I32`, `U32`)
- Typed query filters, callback iteration, stable guards, and `for...of`
- Entity-plus-component iteration without repeated reads
- Tags, multi-components, relations, graph queries, and breadth-first search
- System lifecycle, stages, and feature bootstrap
- Independent event receivers, typed state, and dirty notifications
- Batch, clone, copy, and JSON snapshots with explicit schema IDs and codecs

## Descriptors and runtime context

`createFeature({...})` groups world setup hooks without feature classes. `createSystem({...})` can create a typed per-registration context for query caches and runtime data. `state({...})` describes plain data and typed actions, with a separate runtime context when needed. State descriptors require a non-empty `stableId` so saved data can be matched across versions.

## Packages

- `@forge-ecs/core` provides the typed ECS runtime and declarations.
- `@forge-ecs/eslint-plugin` provides ESLint rules for ForgeECS code.
- `@forge-ecs/examples` runs the executable example programs.
- [ForgeECS DevTools](docs/en/devtools.md) adds a read-only Chrome inspection panel and optional development adapter, distributed free through GitHub Releases.
- [`@forge-ecs/utility-ai`](packages/utility-ai/README.md) provides typed utility-based action selection.
- [`@forge-ecs/spatial`](packages/spatial/README.md) provides 2D point-center proximity queries.
- [`@forge-ecs/ik`](packages/ik/README.md) provides a standalone, constraint-aware 2D FABRIK solver.

The following packages are prepared in the repository as 0.1.0 and have not yet been published.

- [`@forge-ecs/goap`](packages/goap/README.md) — Goal-oriented action planning.
- [`@forge-ecs/grid`](packages/grid/README.md) — Grid occupancy and spatial queries.
- [`@forge-ecs/inventory`](packages/inventory/README.md) — Inventory and resource reservations.
- [`@forge-ecs/jobs`](packages/jobs/README.md) — Job queues and assignment.
- [`@forge-ecs/path-finding`](packages/path-finding/README.md) — A* path finding on weighted graphs.

## Install

Install the core package:

```sh
pnpm add @forge-ecs/core
```

```sh
npm install @forge-ecs/core
```

See the [installation guide](docs/en/02-installation.md) for runtime and TypeScript setup.

## Quick start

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

The stable callback guard prevents structural changes while the callback is running. See [queries and iteration modes](docs/en/08-queries.md) for the complete contract. Run the broader [example suite](examples/README.md) with `pnpm examples`.

## Development

For development commands and contribution guidance, see [CONTRIBUTING.md](CONTRIBUTING.md). Implementation is in `src`, standalone examples are in `examples`, and `dist` is generated by the build. The [full guide](docs/en/index.md) contains 24 chapters.

## Inspiration and attribution

ForgeECS was independently implemented in TypeScript and was inspired by the architecture and documentation of [StaticECS for C#](https://github.com/Felid-Force-Studios/StaticEcs). ForgeECS is a separate project and does not port or include StaticECS code.

Released under the [MIT License](LICENSE). Created by [VitProg](https://github.com/VitProg).

## Measurements

See [benchmarks and API guidance](docs/ru/24-benchmarks.md) for methodology and recorded results. The historical measurements retain their original environment and timestamps and should not be read as fresh measurements of this standalone repository. The C# comparison is optional and its harness requires a separately obtained, authorized StaticECS 2.2.9 source path. Standard package checks do not require .NET or Unity.
