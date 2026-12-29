# Examples

Explore larger browser demonstrations alongside small, self-contained programs about individual ForgeECS concepts.

## Large project showcase

### Lots of Cubes

![Lots of Cubes running in WebGPU with 1,000 cubes and live CPU timing metrics](/showcase/lots-of-cubes.jpg)

An integrated ForgeECS numeric simulation sends packed transforms to a PixiJS 3D batch renderer. The demo includes 1,000–10,000 cube controls, pause/reset, camera orbit, and CPU timing metrics. GPU execution time is not measured.

[Open the live demo](https://forge-ecs.vikbite.eu/demos/cubes/) · [GitHub Pages mirror](https://vitprog.github.io/forge-ecs-cubes/) · [Source repository](https://github.com/VitProg/forge-ecs-cubes) · [Project details](showcase.md)

### N-body

![N-body galaxy simulation running in the browser with live CPU metrics](/showcase/nbody.jpg)

A small 2D galaxy uses ForgeECS numeric columns and CPU-computed softened pair forces. It includes seeded reset, pause and time-scale controls, pan/zoom, and CPU-only timing metrics.

[Open the N-body demo](https://forge-ecs.vikbite.eu/demos/nbody/) · [GitHub Pages mirror](https://vitprog.github.io/forge-ecs-nbody/) · [Source](https://github.com/VitProg/forge-ecs-nbody) · [Project details](showcase.md)

## Small runnable examples

## Contents

### Foundations and data

- [Worlds, entities, and identity](examples/basics.md)
- [Object and numeric components, tags](examples/components-tags.md)

### Queries and relations

- [Filters and query traversal](examples/queries.md)
- [Numeric storage and direct columns](examples/numeric-columns.md)
- [Batch operations, copying, and cloning](examples/batch-copy.md)
- [Repeated component records](examples/multi.md)
- [Graph queries and traversal](examples/relations-graphs.md)

### Application logic

- [A small update system](examples/movement.md)
- [Owned and borrowed resources](examples/resources.md)
- [Independent event receivers](examples/events.md)
- [Lifecycle, stages, and scheduling](examples/systems.md)
- [Feature bootstrap](examples/features.md)

### State, persistence, and safety

- [Typed state and change notifications](examples/state-events.md)
- [Detailed collection changes](examples/detailed-state.md)
- [Cleanup across entity teardown and reload](examples/destruction.md)
- [Stable schemas and GID codecs](examples/snapshots.md)
- [Expected safety errors](examples/contracts.md)

Each page explains the goal and sequence, lists the result checked by runtime assertions, and provides a collapsed full-source section.

Run all 17 programs with `pnpm dlx @forge-ecs/examples`. Use `--list` to see available slugs or pass one slug, such as `queries`.
