# Changelog

## 0.2.1

- Expose runtime rendering contexts and optional renderer and focus callbacks for DevTools.

## 0.2.0

- Add an opt-in tap selection policy with a shared CSS-pixel movement threshold, matching-pointer checks, and suppression after drag, cancellation, or outside release. The existing `pointerdown` default remains unchanged.
- Add `PixiSelectionClearRequest` for an explicitly configured interactive background target. Selection state remains application-owned.
- Export the pure `@forge-ecs/pixi/pointer-selection` gesture helper for adapter reuse.

## 0.1.0

- Add entity-owned PixiJS 8 visual factories with transform and visibility synchronization, pointer-selection events, and cleanup for component, entity, world, and reset lifecycles ([13a025b](https://github.com/VitProg/forge-ecs/commit/13a025b)).
- Support logical visual cloning and explicit save/load rehydration while keeping Pixi roots and listeners as runtime-owned data ([cb948ad](https://github.com/VitProg/forge-ecs/commit/cb948ad), [cb45f53](https://github.com/VitProg/forge-ecs/commit/cb45f53)).
