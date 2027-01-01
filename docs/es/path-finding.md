# Búsqueda de rutas

<!--@include: ../../packages/path-finding/README.es.md{5,}-->

## Moverse por la ruta

Convierte la ruta encontrada en segmentos rectos y asígnalos a una entidad. Instala los paquetes utilizados.

```sh
npm install @forge-ecs/core @forge-ecs/movement @forge-ecs/path-finding @forge-ecs/path-following
```

```ts
import { createWorld } from '@forge-ecs/core';
import { createMovementFeature, Position, Rotation } from '@forge-ecs/movement';
import { findPath } from '@forge-ecs/path-finding';
import {
    createPathFollowingFeature,
    followPath,
    preparePath,
} from '@forge-ecs/path-following';

const points = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
];
const roads = [[{ to: 1, cost: 1 }], [{ to: 2, cost: 1 }], []];
const result = findPath(0, 2, (node) => {
    return roads[node]!;
});
const world = createWorld();

world.features.add(createMovementFeature())
    .add(createPathFollowingFeature());
world.initialize();

try {
    const actor = world.newEntity()
        .set(Position, points[0]!)
        .set(Rotation, { angle: 0 });

    if (result.status === 'found' && result.nodes.length > 1) {
        const path = preparePath(
            result.nodes.slice(1)
                .map((node, i) => {
                    return {
                        kind: 'line' as const,
                        start: points[result.nodes[i]!]!,
                        end: points[node]!,
                    };
                }),
        );

        followPath(actor, path, { speed: 2, maxDistancePerUpdate: 0.5 });
    }

    world.update(1 / 60);
    const position = actor.read(Position);

    console.log(position.x, position.y);
} finally {
    world.dispose();
}
```

Path Finding devuelve nodos y aristas del grafo. Conviértelos en geometría continua para [Path Following](https://forge-ecs.vikbite.eu/es/path-following), que ejecuta el movimiento. Repite la búsqueda cuando cambie el mapa.
