# Changelog

## 0.1.0 — 2027-01-02

- Introduces a backend-neutral staged destruction controller with exact GID/revision validation and bounded queued work.
- Batches cutters per target, prepares immutable carved/split/destroyed fragment data, and updates registrations only after host apply acknowledgement.
- Exposes triangulation, convex pieces, and source-local center-of-mass data through the GeometryBackend contract.
