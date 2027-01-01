# Historial de cambios

## 0.1.1

- Exportó `advancePath(world, entity, dtSeconds, allowedDistance?)` para que un sistema de juego pueda avanzar directamente una entidad controlada por ruta. El presupuesto opcional por llamada también queda limitado por `maxDistancePerUpdate` de la entidad; el sistema normal delega en el mismo helper.

## 0.1.0

- Añadió rutas validadas e inmutables de línea y arco circular, muestreo por distancia, un componente ECS de seguimiento, pausa y reanudación, límites de movimiento, eventos de llegada y una protección frente a la gestión simultánea por movimiento libre ([1f8d60e](https://github.com/VitProg/forge-ecs/commit/1f8d60e)).
