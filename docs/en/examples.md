# Examples

[Changelog](changelog/examples.md)

Explore 17 small, self-contained programs about individual ForgeECS concepts. For larger browser demonstrations, visit the [Showcase](showcase.md).

For optional packages, see [Utility AI](utility-ai.md) and [Spatial Index](spatial.md) for nearby point searches.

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
