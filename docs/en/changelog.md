# Changelog

Published package versions and release highlights. Current package versions come from their workspace manifests. See each package's source changelog for the complete release notes.

## Core — [@forge-ecs/core](index.md)

Source: [CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/CHANGELOG.md)

### 0.5.2

- Added bounded entity and relation scans, lifecycle indicators, and opt-in event-send and state-dispatch observations for read-only inspection tools.

### 0.5.0

- Replaced class-based system and feature declarations with functional factories and world-scoped registration hooks.

### 0.4.1

- Improved published package metadata with an English description and discovery keywords.

### 0.4.0

- Published Core as a standalone package, separate from optional plugins and runnable examples.
- Allowed state descriptors to use constructors or factories while keeping instances isolated.

## Optional packages

### Crowd — [@forge-ecs/crowd](crowd.md)

Source: [packages/crowd/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/crowd/CHANGELOG.md)

#### 0.1.0

- Added a world-bound crowd resolver with swept movement checks, corridor constraints, and stable passing-side choices.
- Added an optional exact-GID progress observer that reports sustained lack of displacement without selecting recovery behavior.

### ESLint plugin — [@forge-ecs/eslint-plugin](eslint.md)

Source: [packages/eslint-plugin/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/eslint-plugin/CHANGELOG.md)

#### 0.1.1

- Improved published package metadata with an English description and discovery keywords.

#### 0.1.0

- Added an ESLint 10 flat-config plugin with rules for descriptor naming, structural mutation in stable queries, world reset inside query callbacks, and async query callbacks.

### IK — [@forge-ecs/ik](ik.md)

Source: [packages/ik/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/ik/CHANGELOG.md)

#### 0.1.0

- Added a fixed-size 2D inverse-kinematics chain with constraint-aware FABRIK-style solving and no runtime ForgeECS or rendering dependency.

### Movement — [@forge-ecs/movement](movement.md)

Source: [packages/movement/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/movement/CHANGELOG.md)

#### 0.1.0

- Added shared numeric 2D position, history, rotation, and velocity descriptors, plus optional free-movement and velocity-orientation systems.

### Path Following — [@forge-ecs/path-following](path-following.md)

Source: [packages/path-following/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/path-following/CHANGELOG.md)

#### 0.1.1

- Exported `advancePath` so an owning gameplay system can advance one path-controlled entity directly, with per-call distance capped by its configured maximum.

#### 0.1.0

- Added validated line and circular-arc paths, distance sampling, an ECS path-following component, pause/resume controls, movement limits, arrival events, and a free-movement ownership guard.

### Pixi — [@forge-ecs/pixi](pixi.md)

Source: [packages/pixi/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/CHANGELOG.md)

#### 0.2.0

- Added opt-in tap selection with same-pointer and CSS-pixel movement checks. Drag, cancellation, and outside release suppress selection, while `pointerdown` remains the default.
- Added `PixiSelectionClearRequest` for an explicitly configured interactive background target. Selection state remains application-owned.
- Exported the shared pure `@forge-ecs/pixi/pointer-selection` gesture helper.

#### 0.1.0

- Added entity-owned PixiJS 8 visual factories with transform and visibility synchronization, pointer-selection events, and lifecycle cleanup.
- Added logical visual cloning and explicit save/load rehydration while keeping Pixi roots and listeners as runtime-owned data.

### Pixi 3D — [@forge-ecs/pixi-3d](pixi-3d.md)

Source: [packages/pixi-3d/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/CHANGELOG.md)

#### 0.2.0

- Added opt-in tap selection for direct 3D roots with same-pointer and CSS-pixel movement checks. Drag, cancellation, and outside release suppress selection, while `pointerdown` remains the default.
- Added `Pixi3DSelectionClearRequest` for an explicitly configured interactive 3D background target. Selection state remains application-owned.
- Reused the shared gesture helper from `@forge-ecs/pixi` `^0.2.0`.

#### 0.1.0

- Added typed PixiJS 3D view factories for `Container3D` and `Mesh3D`, direct component bindings, XY-to-XZ mapping, and pose interpolation.
- Added exact-GID selection events, entity-owned root cleanup, clone-safe runtime references, and per-entity batched-slot leases.

### Spatial — [@forge-ecs/spatial](spatial.md)

Source: [packages/spatial/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/spatial/CHANGELOG.md)

#### 0.2.0

- Added bulk synchronization from numeric component columns while preserving configured F32 or F64 storage precision.

#### 0.1.0

- Added a typed 2D uniform-grid index with radius and nearest queries, reusable caller-owned candidate buffers, and incremental entity updates.

### Utility AI — [@forge-ecs/utility-ai](utility-ai.md)

Source: [packages/utility-ai/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/utility-ai/CHANGELOG.md)

#### 0.2.0

- Aligned Utility AI with the functional Core API and added entity-bound action context for reading agent components.

#### 0.1.0

- Added typed utility domains, independent decision channels, action scoring, lifecycle callbacks, and isolated mutable state per agent activation.

## Runnable examples — [@forge-ecs/examples](examples.md)

Source: [examples/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/examples/CHANGELOG.md)

### 0.2.0

- Updated the packaged runnable examples for the functional Core system and feature APIs.

### 0.1.0

- Added the standalone `@forge-ecs/examples` package and CLI for listing and running its programs.
