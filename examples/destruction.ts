import { all, component, createWorld, multiComponent, relation } from '../src/index.js';

let nativeHandles = 0;
const Body = component(
    () => {
        return { area: 10 };
    },
    {
        stableId: 'body-v1',
        onAdd: () => {
            return nativeHandles++;
        },
        onDelete: () => {
            return nativeHandles--;
        },
    },
);
const hit = multiComponent(
    () => {
        return { radius: 0 };
    },
    { stableId: 'hit-v1' },
);
const fragments = relation({ many: true, stableId: 'fragments-v1' });
const ecs = createWorld();

ecs.types.component(Body)
    .multi(hit)
    .relation(fragments);
ecs.initialize();

const asteroid = ecs.newEntity()
    .set(Body, { area: 10 });

asteroid.multi(hit)
    .add({ radius: 1 });
// This mock split exercises ECS lifetimes; geometry and physics belong to a host adapter.
ecs.query(all(Body, hit))
    .forEach((entity) => {
        const fragment = ecs.newEntity()
            .set(Body, { area: entity.read(Body).area / 2 });

        entity.link(fragments, fragment);
        entity.multi(hit)
            .clear();
    });

const json = ecs.save();

for (let i = 0; i < 5; i++) {
    ecs.load(json);
}

if (nativeHandles !== 2 || ecs.entityCount !== 2) {
    throw new Error('Snapshot ownership failed');
}

ecs.dispose();

if (Number(nativeHandles) !== 0) {
    throw new Error('Native handle leak');
}

console.log(
    'destruction: repeated hits, split mock, links, snapshots and ownership cleanup',
);
