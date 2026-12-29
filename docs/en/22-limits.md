# Architecture and limits

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Full guide](index.md) · API **0.4.0**

The library uses unique runtime descriptors and ordinary World instances. Data types are inferred from descriptors.

Object components are stored as indexed JavaScript objects. Numeric components use TypedArray columns with checked object views. Presence masks and prepared query bindings are reused. Regular iterations allow structural changes with live rechecks. Stable iterations forbid them for the duration of a callback. Iterators use a lazy snapshot and check candidates before yielding, but do not hold a guard between calls to `next`.

JSON snapshots require explicit stable IDs and codecs for complex values. Data is restored into schemas registered in advance. Serialization is not general-purpose cloning of arbitrary objects and does not automatically include user services.

The library does not implement clusters or streaming, parallel workers or jobs, component Added/Changed/Mut tracking, Enable/Disable, weighted or pattern graph queries, deep subgraph cloning, partial snapshots, automatic schema migrations, an editor inspector, or integration with a particular renderer or physics engine. Detailed contracts and limits are collected in the [architecture reference](ARCHITECTURE.md).

## Guarantee boundaries

| Boundary          | What is guaranteed                                           | What remains the application's responsibility                             |
| ----------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------- |
| Data types        | A descriptor is tied to set/ref/query/event/state            | Do not bypass types with `any` or arbitrary casts                         |
| Entity lifetime   | Stale handles do not become a new entity when recycled       | Pass a gid for long-lived references and check with `resolve`             |
| Stable callback   | Structural calls are forbidden during a synchronous callback | Do not keep borrowed refs or columns for use after `await`                |
| Regular iteration | Starting candidates and live rechecks                        | Do not treat an old ref as valid after set/delete/destroy                 |
| Events            | Independent cursors and batch boundaries                     | Do not mutate shared payloads in ways that surprise other receivers       |
| Snapshots         | Schema validation and restore by stable ID                   | Version data, validate external formats, manage file slots and migrations |

## What to do when a mechanism is not available

For parallel processing, you can design independent worlds and exchange data at the host level. ForgeECS does not provide a shared thread-safe mutable World. For streaming or multiple levels of detail, start with explicit batches, events, and application resources. For renderer and physics handles, define your own ownership hooks and observe safe points.

Do not emulate a missing feature by accessing low-level World methods with numeric IDs. That bypasses Entity's convenient lifetime contract and does not automatically provide the needed semantics.

---

[← Recipes](21-recipes.md) · [Contents](index.md) · [Export reference →](23-api-reference.md)
