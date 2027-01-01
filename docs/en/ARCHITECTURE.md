# Architecture, Limits, and Extensions

Current for API **0.5.3**, 2027-01-01. Ideas from StaticECS influenced the architecture.

## Internal module layout

The published API remains **0.5.3**. The repository's Core modularization is an internal refactor and has not been published as a new package release. Public exports continue through `src/index.ts`.

- Entity and query contracts are separated into `src/entity.ts`, `src/query.ts`, and `src/query-types.ts`.
- `src/world.ts` remains the World coordinator. Shared internal contracts are in `src/world-internal.ts` and `src/world-types.ts`.
- Component registration and storage use `src/internal/world-store-registry.ts` and `src/internal/component-store.ts`. Numeric and Multi storage remain in `src/numeric.ts` and `src/multi.ts`.
- Graph traversal, relation indexing, relation operations, query-cache evaluation, and filter compilation have internal modules under `src/internal/`.
- `src/features.ts` is a public facade over `src/features/feature-registry.ts` and the factories and registries under `src/systems/`.
- `src/state.ts` is a public facade over the state types, factory, handle, registry, sections, and codec modules under `src/state/`.
- Entity/component query execution loops, selection terminals, and lazy iterators are in `src/internal/query-execution.ts` and `src/internal/query-selection.ts`.
- Resource registration and ownership are handled by `src/internal/resources.ts`.
- Entity copy and clone flows are in `src/internal/entity-copy.ts`.
- Snapshot preparation, writing, header validation, serialization, flat codecs, and restore loops are under `src/internal/snapshot/`. World retains the safe-point and lifecycle coordination around reset, epoch publication, installation, and cleanup.

At checkpoint `abd9e0a`, build, public type checks, consumer type checks, and 161/161 ordinary runtime tests passed. The benchdoraku benchmark remained explicitly excluded. Earlier checkpoints include 108 targeted tests at `182020c`, 43 relation-index tests at `d0de320`, and 48 World/state/audit tests plus type checks and build for snapshot preparation at `a931738`. Query execution, selection, component-store operations, entity copy/clone, resources, snapshot preparation/write/restore, and relation target deletion policy have extracted boundaries. The Core modularization on this branch is complete. World retains guards, entity lifecycle, subsystem wiring, and snapshot commit/cleanup. The branch has not been merged into main, and the published package remains 0.5.3. No performance gain is claimed from code movement.

## Core contracts

### Typed descriptors

`component`, `multiComponent`, `numericComponent`, `tag`, `event`, `resource`, `relation`, and `state` create unique descriptors. A variable name is not a lookup key. Runtime lookup uses the descriptor itself, while `stableId` identifies a persisted schema. Declare descriptors once and reuse them across systems.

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

### World and Entity

`createWorld()` creates an independent container. `Entity` is a wrapper with a checked lifetime, while `entity.gid` is an identifier for passing between systems and across lifetime boundaries. A world does not accept entities owned by another world.

### Query filters and iteration

Filters are built with the `all`, `none`, `any`, `and`, `or`, `not`, `relatedTo`, `relatedFrom`, `reachableTo`, `reachableFrom`, `withTarget`, and `withSource` factories.

Regular `forEach` and `forEachComponents` use a snapshot of candidates. Before each callback, entity existence and filter membership are checked again. New entities are not added to an iteration already in progress. `forEachStable` and `forEachStableComponents` synchronously protect structural composition during the callback pass. `forEachColumns` provides matching IDs and TypedArray columns for numeric components.

`forEachEntityComponents((entity, position, velocity) => {})` passes the entity and components as separate arguments. The stable variant is named `forEachStableEntityComponents`.

`query.iterate()` and `[Symbol.iterator]()` yield `Entity` values. `query.iterateComponents()` yields a separate readonly tuple `[Entity, ...mandatory component values]` for each entity. The iterator captures a snapshot lazily on its first `next()`. Before each yield it checks composition and `where` again, then reads components afresh. It does not hold a structural guard between yields. `reset` and `load` invalidate an iteration that has started. After `dispose`, the next `next()` throws. Early exit from `for...of` does not leave a guard behind. Iterators allocate iteration objects and tuples. There is no separate performance measurement for this allocation.

### Storage and lifetime

A regular `component` stores a JavaScript record. `numericComponent({ x: F32 })` defines an explicit layout on a `Float32Array`, `F64`, `I32`, or `U32`. The entity API remains typed, while `forEachColumns` is intended for dense numeric loops. TypedArrays retain their usual rounding and overflow behavior. `ref` for numeric data may create an accessor view, so it should not be treated as equivalent to direct column access.

`read` provides a shallow `Readonly<T>` at compile time. It does not make nested values deeply immutable. Do not use saved references after their component or entity has been removed. Provide `clone` when nested values need copying. `onAdd` and `onDelete` manage runtime resources owned by a component.

### Systems, features, and state

`createSystem` validates a stateless callback, lifecycle object, or per-registration context definition. The registry creates a private runner for each registration. `createCallOnceSystem` and `createEventSystem` describe one-time work and event handlers. Register systems separately through `ecs.systems`.

`createFeature` returns an identity-based setup descriptor with optional `registerTypes`, `registerState`, `registerServices`, and `registerSystems` hooks. All feature descriptors run each phase in order before system contexts initialize. `state({...})` creates a typed descriptor with data, actions, and optional per-world runtime context. Its handle exposes `read`, typed setters, `actions`, `changedEvent`, and `resource`. Event envelopes contain their payload in `.value`. A state-change event contains `.state` and `.dirty`.

Lifecycle objects use the `init`, `update`, `destroy`, and `handle` methods. The world is synchronous and is not thread-safe for concurrent structural changes.

### Events and relations

Event receivers have independent cursors. A receiver's `forEach` captures the upper read boundary. Receivers share payload objects unless the descriptor defines `clone`. Relations support outgoing and incoming links, target-deletion policies, and reachability queries. Graph traversals handle cycles, but the library does not provide a general language for arbitrary graph patterns or weighted paths.

### Save and load

Snapshots use JSON schema version 1. `flatCodec` works for flat records. Nested values and external data require a custom codec that validates `unknown`. Snapshots include only registered schemas for components, tags, Multi, relations, state, and owned resources. Events, systems, and external graphics or physics handles are excluded.

Call save, load, reset, and dispose at a safe point outside queries, lifecycle callbacks, event reads, and state dispatch. Input validation happens before old entities are cleared. A lifecycle error while applying a snapshot does not guarantee a full rollback to the old world.

## API extensions

- A prepared query cache reuses a matching snapshot until a structural mutation. `where` is evaluated on each pass against current data.
- Logical filters, terminal query methods, entity batch operations, clone/copy, relation filters, and BFS are available through the typed API.
- Numeric storage and column callbacks provide a separate path for numeric kernel loops.
- Strict TypeScript declarations and standalone headless examples make it possible to check contracts without a host dependency.

## Limits

| Area              | Current contract                                                                     |
| ----------------- | ------------------------------------------------------------------------------------ |
| Threads and jobs  | The world is synchronous. Concurrent mutations are unsupported.                      |
| Tracking          | There is no automatic component Added/Changed/Mut tracking.                          |
| Enable/disable    | There is no dedicated entity or component enable/disable mechanism.                  |
| Entity partitions | There are no clusters, chunks, or streaming worlds.                                  |
| Storage           | JavaScript GC, object/view allocations, and TypedArray storage have their own costs. |
| Graphs            | There are no weighted paths or arbitrary graph patterns.                             |
| Persistence       | There are no schema migrations, streaming saves, or fully transactional loads.       |
| Host integration  | Rendering, physics, UI, and file slots remain the application's responsibility.      |

## Performance and verification

Current results, comparisons, and recommendations are collected in the [benchmark chapter](24-benchmarks.md). They apply to the stated versions and workloads, not to the frame time of an arbitrary application.

Runnable examples and signatures are documented in the [full guide](index.md).
