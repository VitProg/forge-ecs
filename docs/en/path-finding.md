# Path finding

<!--@include: ../../packages/path-finding/README.md{5,}-->

## Move along the route

Convert a successful search into line sections and assign them to an entity. Install the packages used below.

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

Path Finding returns graph nodes and edges. Map them to continuous geometry for [Path Following](https://forge-ecs.vikbite.eu/path-following), which executes movement. Search again when the map changes.
