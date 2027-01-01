# Changelog

## 0.1.1

- Export `advancePath(world, entity, dtSeconds, allowedDistance?)` so an owning gameplay system can advance one path-controlled entity directly. The optional per-call distance budget is additionally capped by the entity's configured `maxDistancePerUpdate`; the regular path-following system delegates to the same helper.

## 0.1.0

- Add validated, immutable line and circular-arc paths with distance sampling and an ECS path-following component, pause/resume controls, movement limits, arrival events, and an ownership guard against simultaneous free movement ([1f8d60e](https://github.com/VitProg/forge-ecs/commit/1f8d60e)).
