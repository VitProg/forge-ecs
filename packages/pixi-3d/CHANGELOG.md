# Changelog

## 0.2.2 — 2027-01-01

# Pixi 3D 0.2.2

- Add a lazy inspection-highlight controller for direct meshes and leased batch instances. The cyan contour and soft outer layers respect scene depth.
- Expose the controller through rendering contexts and `createPixi3DInspectionHighlight(parent)` for custom renderers. It follows current matrices and releases diagnostic resources when inspection ends.
- Preserve application materials and shared geometry. Unsupported planar, deformed, billboarded, sheared or transparent targets retain the caller's bounds highlight.
- Update the English, Russian and Spanish setup and API guides.

## 0.2.1

- Expose runtime rendering contexts and optional renderer and focus callbacks for DevTools.
- Batch leases provide `setGeometry(geometry, owner?)` and `readSnapshot(owner?)`. A snapshot copies the batch-local matrix and visibility, and reports geometry only when set through the lease. Stale leases or mismatched owners cannot read or modify the slot.

## 0.2.0

- Add the shared opt-in tap selection policy for direct 3D roots, including same-pointer and CSS-pixel movement checks plus drag, cancellation, and outside-release suppression. The existing `pointerdown` default remains unchanged.
- Add `Pixi3DSelectionClearRequest` for an explicitly configured interactive 3D background target. Selection state remains application-owned.
- Depend on `@forge-ecs/pixi` `^0.2.1` for the shared `@forge-ecs/pixi/pointer-selection` gesture helper.

## 0.1.0

- Add typed PixiJS 3D view factories for `Container3D` and `Mesh3D`, with direct component bindings, logical XY-to-world-XZ mapping, and pose interpolation ([1f8d60e](https://github.com/VitProg/forge-ecs/commit/1f8d60e), [cb948ad](https://github.com/VitProg/forge-ecs/commit/cb948ad)).
- Add exact-GID selection events, entity-owned root cleanup, clone-safe runtime references, and per-entity batched-slot leases ([cb948ad](https://github.com/VitProg/forge-ecs/commit/cb948ad)).
