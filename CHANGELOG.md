# Changelog

## 0.5.1

- Add bounded `World.scanEntities` and `World.scanRelations` APIs for external read-only tools. Relation cursors are opaque, single-use and validated against world, descriptor, entity, direction and structural version.
- Expose `World.entityEpoch` and `World.isDisposed` for lifecycle validation.
- Add opt-in `EventBus.observe` notifications for send attempts, completion and failures, including sends without receivers. Observers do not retain the gameplay event queue.
- Add `CoreState.observeDispatch` notifications for captured batches, commit and rollback. Diagnostic callback errors are isolated without changing gameplay dispatch semantics.
- Document the optional ForgeECS DevTools adapter and Chrome extension in English, Russian and Spanish, including development guards, HMR cleanup and production exclusion.

These APIs have no dependency on the DevTools package. Dispatch observations do not reconstruct every state assignment; profiling remains explicit and synchronous.
