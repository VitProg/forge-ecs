# Runnable examples

These small TypeScript programs exercise the public ForgeECS package API. Each file is an independent Node.js program with runtime assertions for its main result and selected safety contracts.

Run every example from the repository root with:

```sh
pnpm examples
```

The command compiles the project and automatically runs every compiled `examples/*.ts` file in a separate Node.js process. It requires Node.js 22 or newer and the repository's installed pnpm dependencies. The examples import the local source tree so they can be used before the first npm release.

For descriptions of every program, its API coverage, runtime assertions, and source link, see the [runnable examples catalog](../docs/en/examples.md).

## Programs

| File                  | Focus                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------- |
| `basics.ts`           | World setup, typed entities, GIDs, slot reuse, and stale references                   |
| `components-tags.ts`  | Object and numeric components, tag presence, and optional lookup                      |
| `queries.ts`          | Presence/logical filters, `where`, terminals, callbacks, iteration, and stable guards |
| `numeric-columns.ts`  | Numeric record views, direct TypedArray columns, and rejected invalid writes          |
| `batch-copy.ts`       | `setMany`, copying, cloning, and query batch operations                               |
| `multi.ts`            | Repeated records, removal modes, bounds, and cleanup                                  |
| `movement.ts`         | A minimal system-driven component update                                              |
| `relations-graphs.ts` | Many-relations, reverse queries, reachability, shortest paths, and target cleanup     |
| `resources.ts`        | Owned lifecycle, borrowed aliases, deletion, and reset behavior                       |
| `events.ts`           | Independent receiver cursors and late subscriptions                                   |
| `systems.ts`          | Lifecycle, host-driven stages, ordering, and rate-limited updates                     |
| `features.ts`         | Feature bootstrap and one-shot system setup                                           |
| `detailed-state.ts`   | Detached collection changes and typed event dispatch                                  |
| `state-events.ts`     | Typed state, dirty masks, event-driven updates, and change receivers                  |
| `destruction.ts`      | Multi-data, relation changes, snapshot reload, and resource cleanup hooks             |
| `snapshots.ts`        | Stable schemas, custom GID codecs, and safe load validation                           |
| `contracts.ts`        | Expected missing-component, nested-read, and structural-guard errors                  |

These are executable guides, not exhaustive tests or performance measurements. They do not provide rendering, physics, or other host-application adapters. API edge cases and implementation contracts remain documented in `docs/en/` and covered by the test suite.
