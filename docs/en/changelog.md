# Changelog

Published package releases. Notes below are collected from the corresponding source changelogs; DevTools is maintained in its own repository.

## Core — [@forge-ecs/core](index.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/CHANGELOG.md)

### 0.5.4 — 2027-01-01

- Added optional descriptor-owned `toString(value)` formatting for diagnostic tools. Names and formatting stay beside component definitions, without coupling Core to a particular inspector.
- Split entity, query, storage, relation, state, system-registration and snapshot responsibilities into focused internal modules while preserving the public entry point and runtime behavior.
- Restored the published Movement, Path Following and Crowd package sources and Spatial 0.2.0 to the workspace, with their examples and CI coverage.
- Added reviewed multilingual release drafts, version/dependency updates and resumable publication tooling.

### 0.5.3

- Add `World.getCatalog()` to collect registered definitions on demand. Descriptor and system metadata can include optional names and descriptions.
- Add `world.systems.observeExecutions()` for opt-in synchronous system execution observations. The last unsubscribe restores original functions.

### 0.5.2

- Add bounded `World.scanEntities` and `World.scanRelations` APIs for read-only inspection tools. Relation cursors are opaque, single-use, and validated against their world, descriptor, entity, direction, and structural version ([db59b20](https://github.com/VitProg/forge-ecs/commit/db59b20)).
- Expose `World.entityEpoch` and `World.isDisposed` for lifecycle validation.
- Add opt-in `EventBus.observe` notifications for send attempts, completion, and failures, including sends without receivers. Observers do not retain the gameplay event queue.
- Add `CoreState.observeDispatch` notifications for captured batches, commit, and rollback. Errors from diagnostic callbacks are isolated from gameplay dispatch.
- Document the optional ForgeECS DevTools adapter and Chrome extension, including development guards, HMR cleanup, and production exclusion ([2cfb218](https://github.com/VitProg/forge-ecs/commit/2cfb218)).

These APIs do not depend on the DevTools package. Dispatch observations do not reconstruct every state assignment. Profiling remains explicit and synchronous.

### 0.5.0

- Replace class-based system and feature declarations with functional factories and world-scoped registration hooks ([907aa38](https://github.com/VitProg/forge-ecs/commit/907aa38)).

### 0.4.1

- Improve published package metadata with an English description and discovery keywords ([f3d0c66](https://github.com/VitProg/forge-ecs/commit/f3d0c66)).

### 0.4.0

- Prepare `@forge-ecs/core` as a standalone package, separate from optional plugins and runnable examples ([09d6c63](https://github.com/VitProg/forge-ecs/commit/09d6c63)).
- Allow `state()` descriptors to use either a constructor or a factory while keeping state instances isolated per descriptor ([aeae425](https://github.com/VitProg/forge-ecs/commit/aeae425)).

## crowd — [@forge-ecs/crowd](crowd.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/crowd/CHANGELOG.md)

### 0.1.0

- Add a world-bound crowd resolver with swept local movement checks, corridor constraints, and stable passing-side choices, backed by the spatial index ([1f8d60e](https://github.com/VitProg/forge-ecs/commit/1f8d60e), [f937ceb](https://github.com/VitProg/forge-ecs/commit/f937ceb)).
- Add an optional exact-GID progress observer that reports sustained lack of actual displacement without choosing recovery behavior ([54734e8](https://github.com/VitProg/forge-ecs/commit/54734e8)).

## eslint-plugin — [@forge-ecs/eslint-plugin](eslint.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/eslint-plugin/CHANGELOG.md)

### 0.1.1

- Improve npm package metadata with an English description and discovery keywords ([f3d0c66](https://github.com/VitProg/forge-ecs/commit/f3d0c66)).

### 0.1.0

- Add an ESLint 10 flat-config plugin with rules for descriptor naming, structural mutation in stable queries, world reset inside query callbacks, and async query callbacks ([478dd3d](https://github.com/VitProg/forge-ecs/commit/478dd3d)).

## ik — [@forge-ecs/ik](ik.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/ik/CHANGELOG.md)

### 0.1.0

- Add a fixed-size 2D inverse-kinematics chain with constraint-aware FABRIK-style solving and no runtime ForgeECS or rendering dependency ([907aa38](https://github.com/VitProg/forge-ecs/commit/907aa38)).

## movement — [@forge-ecs/movement](movement.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/movement/CHANGELOG.md)

### 0.1.0

- Add shared numeric 2D position, history, rotation, and velocity descriptors, plus opt-in free-movement and velocity-orientation systems ([93e0f24](https://github.com/VitProg/forge-ecs/commit/93e0f24), [1f8d60e](https://github.com/VitProg/forge-ecs/commit/1f8d60e)).

## path-following — [@forge-ecs/path-following](path-following.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/path-following/CHANGELOG.md)

### 0.1.1

- Export `advancePath(world, entity, dtSeconds, allowedDistance?)` so an owning gameplay system can advance one path-controlled entity directly. The optional per-call distance budget is additionally capped by the entity's configured `maxDistancePerUpdate`; the regular path-following system delegates to the same helper.

### 0.1.0

- Add validated, immutable line and circular-arc paths with distance sampling and an ECS path-following component, pause/resume controls, movement limits, arrival events, and an ownership guard against simultaneous free movement ([1f8d60e](https://github.com/VitProg/forge-ecs/commit/1f8d60e)).

## pixi — [@forge-ecs/pixi](pixi.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/CHANGELOG.md)

### 0.2.1

- Expose runtime rendering contexts and optional renderer and focus callbacks for DevTools.

### 0.2.0

- Add an opt-in tap selection policy with a shared CSS-pixel movement threshold, matching-pointer checks, and suppression after drag, cancellation, or outside release. The existing `pointerdown` default remains unchanged.
- Add `PixiSelectionClearRequest` for an explicitly configured interactive background target. Selection state remains application-owned.
- Export the pure `@forge-ecs/pixi/pointer-selection` gesture helper for adapter reuse.

### 0.1.0

- Add entity-owned PixiJS 8 visual factories with transform and visibility synchronization, pointer-selection events, and cleanup for component, entity, world, and reset lifecycles ([13a025b](https://github.com/VitProg/forge-ecs/commit/13a025b)).
- Support logical visual cloning and explicit save/load rehydration while keeping Pixi roots and listeners as runtime-owned data ([cb948ad](https://github.com/VitProg/forge-ecs/commit/cb948ad), [cb45f53](https://github.com/VitProg/forge-ecs/commit/cb45f53)).

## pixi-3d — [@forge-ecs/pixi-3d](pixi-3d.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/CHANGELOG.md)

### 0.2.2 — 2027-01-01

- Add a lazy inspection-highlight controller for direct meshes and leased batch instances. The cyan contour and soft outer layers respect scene depth.
- Expose the controller through rendering contexts and `createPixi3DInspectionHighlight(parent)` for custom renderers. It follows current matrices and releases diagnostic resources when inspection ends.
- Preserve application materials and shared geometry. Unsupported planar, deformed, billboarded, sheared or transparent targets retain the caller's bounds highlight.
- Update the English, Russian and Spanish setup and API guides.

### 0.2.1

- Expose runtime rendering contexts and optional renderer and focus callbacks for DevTools.
- Batch leases provide `setGeometry(geometry, owner?)` and `readSnapshot(owner?)`. A snapshot copies the batch-local matrix and visibility, and reports geometry only when set through the lease. Stale leases or mismatched owners cannot read or modify the slot.

### 0.2.0

- Add the shared opt-in tap selection policy for direct 3D roots, including same-pointer and CSS-pixel movement checks plus drag, cancellation, and outside-release suppression. The existing `pointerdown` default remains unchanged.
- Add `Pixi3DSelectionClearRequest` for an explicitly configured interactive 3D background target. Selection state remains application-owned.
- Depend on `@forge-ecs/pixi` `^0.2.1` for the shared `@forge-ecs/pixi/pointer-selection` gesture helper.

### 0.1.0

- Add typed PixiJS 3D view factories for `Container3D` and `Mesh3D`, with direct component bindings, logical XY-to-world-XZ mapping, and pose interpolation ([1f8d60e](https://github.com/VitProg/forge-ecs/commit/1f8d60e), [cb948ad](https://github.com/VitProg/forge-ecs/commit/cb948ad)).
- Add exact-GID selection events, entity-owned root cleanup, clone-safe runtime references, and per-entity batched-slot leases ([cb948ad](https://github.com/VitProg/forge-ecs/commit/cb948ad)).

## spatial — [@forge-ecs/spatial](spatial.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/spatial/CHANGELOG.md)

### 0.2.0

- Add bulk synchronization from numeric component columns while preserving the configured F32 or F64 storage precision ([99f97c9](https://github.com/VitProg/forge-ecs/commit/99f97c9)).

### 0.1.0

- Add a typed 2D uniform-grid index with radius and nearest queries, caller-owned reusable candidate buffers, and incremental entity updates ([95eae30](https://github.com/VitProg/forge-ecs/commit/95eae30)).

## utility-ai — [@forge-ecs/utility-ai](utility-ai.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/packages/utility-ai/CHANGELOG.md)

### 0.2.0

- Align Utility AI with the functional ForgeECS Core API and provide entity-bound action context for reading agent components ([c491fa2](https://github.com/VitProg/forge-ecs/commit/c491fa2), [907aa38](https://github.com/VitProg/forge-ecs/commit/907aa38)).

### 0.1.0

- Add typed utility domains, independent decision channels, action scoring and lifecycle callbacks, with isolated mutable state per agent activation ([5cd6d73](https://github.com/VitProg/forge-ecs/commit/5cd6d73), [bf44a03](https://github.com/VitProg/forge-ecs/commit/bf44a03)).

## Runnable examples — [@forge-ecs/examples](examples.md)

[Changelog](https://github.com/VitProg/forge-ecs/blob/main/examples/CHANGELOG.md)

### 0.2.0

- Update the packaged runnable examples for the functional Core system and feature APIs ([907aa38](https://github.com/VitProg/forge-ecs/commit/907aa38)).

### 0.1.0

- Add the standalone `@forge-ecs/examples` package and CLI for listing and running the included examples ([09d6c63](https://github.com/VitProg/forge-ecs/commit/09d6c63)).

## DevTools — [@forge-ecs/devtools](devtools.md)

[Changelog](https://github.com/VitProg/forge-ecs-devtools/blob/main/CHANGELOG.md)

### 0.2.0

- Breaking: entity labels come from component display metadata; the `entityLabel` world option is removed. Move formatting to the component's `toString` metadata.

- Keep entity and query results compact inside narrow panes, with keyboard navigation and full-label tooltips.
- Add a highlighted, collapsible JSON viewer that preserves expanded paths during refresh.
- Keep snapshot status steady during automatic refresh; show the capture time in a tooltip.
- Add depth-aware 3D outlines and soft outer highlighting through the optional Pixi adapter, with bounds highlighting for unsupported targets.

### 0.1.3

- Add the Scene inspector and opt-in PixiJS 2D/3D and batch inspection through `@forge-ecs/devtools-pixi` 0.1.0.
- Add renderer picking, selection, highlighting, explicit focus and entity navigation with scoped sessions and cleanup.
- Present metadata, transforms and captured values as readable fields. Improve nested inspectors, compact lists and toolbar alignment.
- Add draggable tab scrolling with overflow indicators, keyboard navigation and stable expanded sections during refresh.

### 0.1.2

- Add responsive split panes, searchable descriptor filters, stable foldouts and localized installation guides.
- Improve entity and catalog navigation, pagination and panel accessibility.

### 0.1.1

- Replace the green dashboard theme with compact Chrome DevTools-style light and dark surfaces, toolbars, tabs, tables, property trees and selection states.
- Follow the Chrome DevTools theme in `system` mode, including host theme changes. Standalone preview follows the OS theme; explicit light/dark preferences remain available.
- Keep dropdown nodes stable during polling and preserve all existing inspection and capture behavior.

### 0.1.0

Initial adapter and Chrome panel release, including entities, queries, resources, state, events and system diagnostics. Fix dropdowns closing during automatic refresh.

## DevTools Pixi — [@forge-ecs/devtools-pixi](devtools.md)

[Changelog](https://github.com/VitProg/forge-ecs-devtools/blob/main/packages/devtools-pixi/CHANGELOG.md)

### 0.2.0 — 2027-01-01

- Add depth-tested 3D silhouette outlines with a soft cyan halo for supported meshes and valid batch slots through `@forge-ecs/pixi-3d` 0.2.2. Unsupported targets retain bounds highlighting.
- Create highlight resources only during inspection. Clear and dispose them with their owning inspection session, including asynchronous creation and target invalidation; helper meshes remain outside the scene tree and picking.
- Preserve the optional 2D and 3D entry points without adding a 3D runtime to 2D applications or instrumentation to production builds.
- Breaking: require base adapter `@forge-ecs/devtools` ^0.2.0. The inherited world-level `entityLabel` option is removed; move custom labels to component `toString` display metadata.

The Chrome panel is distributed with the matching base DevTools 0.2.0 release. Core is not published by this release.
