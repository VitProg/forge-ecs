# Changelog

## Unreleased

- Add workspace packages for [GOAP](https://forge-ecs.vikbite.eu/goap), [path finding](https://forge-ecs.vikbite.eu/path-finding), [jobs](https://forge-ecs.vikbite.eu/jobs), [inventory](https://forge-ecs.vikbite.eu/inventory), and [grid](https://forge-ecs.vikbite.eu/grid). Each package includes its own examples and tests.
- GOAP plans actions from facts and hands them to the application for execution. Path Finding searches weighted graphs with a configurable expansion budget.
- Jobs coordinates assignments, Inventory reserves and transfers quantities, and Grid provides discrete geometry and atomic cell occupancy.

## 0.5.4 — 2027-01-01

- Added optional descriptor-owned `toString(value)` formatting for diagnostic tools. Names and formatting stay beside component definitions, without coupling Core to a particular inspector.
- Split entity, query, storage, relation, state, system-registration and snapshot responsibilities into focused internal modules while preserving the public entry point and runtime behavior.
- Restored the published Movement, Path Following and Crowd package sources and Spatial 0.2.0 to the workspace, with their examples and CI coverage.
- Added reviewed multilingual release drafts, version/dependency updates and resumable publication tooling.

## 0.5.3

- Add `World.getCatalog()` to collect registered definitions on demand. Descriptor and system metadata can include optional names and descriptions.
- Add `world.systems.observeExecutions()` for opt-in synchronous system execution observations. The last unsubscribe restores original functions.

## 0.5.2

- Add bounded `World.scanEntities` and `World.scanRelations` APIs for read-only inspection tools. Relation cursors are opaque, single-use, and validated against their world, descriptor, entity, direction, and structural version ([db59b20](https://github.com/VitProg/forge-ecs/commit/db59b20)).
- Expose `World.entityEpoch` and `World.isDisposed` for lifecycle validation.
- Add opt-in `EventBus.observe` notifications for send attempts, completion, and failures, including sends without receivers. Observers do not retain the gameplay event queue.
- Add `CoreState.observeDispatch` notifications for captured batches, commit, and rollback. Errors from diagnostic callbacks are isolated from gameplay dispatch.
- Document the optional ForgeECS DevTools adapter and Chrome extension, including development guards, HMR cleanup, and production exclusion ([2cfb218](https://github.com/VitProg/forge-ecs/commit/2cfb218)).

These APIs do not depend on the DevTools package. Dispatch observations do not reconstruct every state assignment. Profiling remains explicit and synchronous.

## 0.5.0

- Replace class-based system and feature declarations with functional factories and world-scoped registration hooks ([907aa38](https://github.com/VitProg/forge-ecs/commit/907aa38)).

## 0.4.1

- Improve published package metadata with an English description and discovery keywords ([f3d0c66](https://github.com/VitProg/forge-ecs/commit/f3d0c66)).

## 0.4.0

- Prepare `@forge-ecs/core` as a standalone package, separate from optional plugins and runnable examples ([09d6c63](https://github.com/VitProg/forge-ecs/commit/09d6c63)).
- Allow `state()` descriptors to use either a constructor or a factory while keeping state instances isolated per descriptor ([aeae425](https://github.com/VitProg/forge-ecs/commit/aeae425)).
