# Seguimiento de rutas

[Historial de cambios](changelog/path-following.md)

Mueve una entidad por una ruta preparada con tramos rectos y arcos circulares. Resulta útil para vehículos, recorridos sobre raíles y objetos que deben seguir las curvas con precisión.

## Instalación

```sh
pnpm add @forge-ecs/core @forge-ecs/movement @forge-ecs/path-following
```

## Ejemplo

```ts
import { createWorld } from '@forge-ecs/core';
import { createMovementFeature, Position, Rotation } from '@forge-ecs/movement';
import {
    createPathFollowingFeature,
    followPath,
    preparePath,
} from '@forge-ecs/path-following';

const ecs = createWorld();

ecs.addFeature(createMovementFeature());
ecs.addFeature(createPathFollowingFeature());
ecs.initialize();
const path = preparePath([
    { kind: 'line', start: { x: 0, y: 0 }, end: { x: 1, y: 0 } },
    {
        kind: 'arc',
        center: { x: 1, y: 1 },
        radius: 1,
        startAngle: -Math.PI / 2,
        sweepAngle: Math.PI / 2,
    },
]);
const actor = ecs.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(Rotation, { angle: 0 });

followPath(actor, path, { speed: 1, maxDistancePerUpdate: 0.1 });
ecs.update(1 / 30);
ecs.dispose();
```

## Cómo funciona

preparePath valida la continuidad, calcula las longitudes y crea una descripción inmutable. El ejecutor avanza por distancia y obtiene la posición y la dirección de la misma trayectoria. maxDistancePerUpdate limita el paso permitido aunque la velocidad permita avanzar más.

## Responsabilidades y límites

pausePathFollowing y resumePathFollowing conservan el progreso; followPath asigna otra ruta y reinicia el avance. PathArrivalEvent se emite una vez por asignación. El paquete no busca rutas ni aplica normas de tráfico. followPath elimina FreeMovementTag; en un pipeline propio, el guard debe ejecutarse antes de ambos ejecutores de movimiento.

[Código del ejemplo](https://github.com/VitProg/forge-ecs/blob/main/packages/path-following/examples/path-following.ts).

## Guardar y cargar

PathFollowing guarda las secciones lógicas, distancia recorrida, velocidad, límite del paso y pausa. Al cargar se valida y prepara la ruta de nuevo, permitiendo continuar en mitad de un arco. Una ruta completada no emite otra llegada después de cargar. Las rutas inválidas se rechazan antes de reiniciar el mundo actual.
