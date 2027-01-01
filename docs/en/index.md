# ForgeECS User Guide

[Changelog](changelog/core.md)

ForgeECS is a TypeScript library for game logic and simulations. Model characters, projectiles, and items as entities with components such as position, velocity, and health. Systems apply your rules to the entities that carry the data they need.

Use ForgeECS when you want to keep application data and behavior organized while leaving rendering and the main loop in control of your host. For example, ForgeECS can update positions while PixiJS draws corresponding sprites. ForgeECS does not include a ready-made PixiJS adapter. This guide covers API **0.5.0**.

## Where to start

For an introduction, read [core concepts](01-concepts.md), [installation](02-installation.md), and the [working quick start](03-quick-start.md). The [runnable examples catalog](examples.md) describes all 17 standalone programs, their API coverage, assertions, and source files. For a gameplay feature, continue with [components](06-components.md), [queries](08-queries.md), [systems](14-systems.md), and [features](15-features.md).

If a callback needs both an entity and its data, start with `forEachEntityComponents` or `forEachStableEntityComponents` in the queries chapter. For `for...of`, use the query directly, `iterate`, or `iterateComponents`.

## Optional packages

[ForgeECS DevTools](devtools.md) adds a read-only Chrome panel for worlds, entities, queries, resources, state, events and systems. Follow the illustrated guide for free GitHub installation, development-only integration and manual updates. [Download the extension and adapter](https://github.com/VitProg/forge-ecs-devtools/releases).

## Additional references

| Document                                   | Purpose                                                        |
| ------------------------------------------ | -------------------------------------------------------------- |
| [Fast queries](FAST-QUERIES.md)            | Callback and iterator APIs, direct columns, and data lifetimes |
| [Architecture and limits](ARCHITECTURE.md) | Data model, contracts, and implementation boundaries           |
| [ESLint plugin](eslint.md)                 | Static checks for component/tag names and query safety         |

## Chapters

| Chapter                                                          | Covers                                                                               |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| [1. Core concepts](01-concepts.md)                               | Main library concepts and where application data belongs                             |
| [2. Installation and setup](02-installation.md)                  | Installing the package and configuring a TypeScript application                      |
| [3. First working example](03-quick-start.md)                    | A complete movement example, from registration through disposal                      |
| [4. Descriptors and types](04-descriptors-and-types.md)          | Descriptor identity, type inference, and the limits of TypeScript checks             |
| [5. World and entity lifetimes](05-world-and-entities.md)        | Worlds, `EntityGID`, entity lifetimes, and ID reuse                                  |
| [6. Components](06-components.md)                                | Access, lifecycle hooks, batches, cloning, and copying                               |
| [7. Numeric components](07-numeric-components.md)                | `F32`/`F64`/`I32`/`U32`, record views, and direct columns                            |
| [8. Queries and iteration modes](08-queries.md)                  | Filters, callback APIs, `for...of`, and mutation rules                               |
| [9. Tags](09-tags.md)                                            | Presence markers without user payloads                                               |
| [10. Multi components](10-multi-components.md)                   | Repeated records, active length, and cleanup                                         |
| [11. Relations and graphs](11-relations-and-graphs.md)           | Relations, graph filters, BFS, paths, and target cleanup                             |
| [12. Resources and dependencies](12-resources.md)                | Typed world dependency registry, ownership, and borrowed aliases                     |
| [13. Events](13-events.md)                                       | Independent receivers, batch reads, and error handling                               |
| [14. Systems and execution order](14-systems.md)                 | Host-invoked stages, explicit order, rate limiting, and system lifecycle             |
| [15. Features and world startup](15-features.md)                 | Grouping feature registrations across bootstrap passes                               |
| [16. State](16-state.md)                                         | State data, change tracking, and notifications                                       |
| [17. Detailed state changes](17-detailed-state.md)               | Detailed collection changes and detached batches                                     |
| [18. Save and load](18-snapshots.md)                             | `stableId`, codecs, identity, and load order                                         |
| [19. Errors, ownership, and cleanup](19-errors-and-ownership.md) | Resource ownership, safe points, and recovery after errors                           |
| [20. Storage and performance](20-storage-and-performance.md)     | Storage, prepared bindings, and iteration choices                                    |
| [21. Recipes](21-recipes.md)                                     | Detect → event → apply, host loops, and integration points                           |
| [22. Architecture and limits](22-limits.md)                      | Current implementation boundaries and unavailable features                           |
| [23. Export reference](23-api-reference.md)                      | Package exports and source layout                                                    |
| [24. Benchmarks and API guidance](24-benchmarks.md)              | Node.js, Chromium, C# comparisons, iteration modes, methodology, and recommendations |

## Authorship and inspiration

ForgeECS is an independent TypeScript implementation. Its architecture and documentation organization were inspired by [StaticECS for C#](https://github.com/Felid-Force-Studios/StaticEcs). ForgeECS is a separate project. It is not a port of StaticECS and does not contain its code.
