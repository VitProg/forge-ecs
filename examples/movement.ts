import { all, component, createWorld, none, tag } from '../src/index.js';

const position = component(() => {
    return { x: 0, y: 0 };
});
const velocity = component(() => {
    return { x: 0, y: 0 };
});
const dead = tag();
const ecs = createWorld();

ecs.types.component(position)
    .component(velocity)
    .tag(dead);
ecs.systems.addUpdate((dt) => {
    ecs.query(all(position, velocity), none(dead))
        .forEach((entity) => {
            const p = entity.ref(position);
            const v = entity.read(velocity);

            p.x += v.x * dt;
            p.y += v.y * dt;
        });
});
ecs.initialize();

const entity = ecs.newEntity()
    .set(position, { x: 10, y: 20 })
    .set(velocity, { x: 2, y: 0 });

ecs.update(0.5);

if (entity.read(position).x !== 11) {
    throw new Error('Movement failed');
}

console.log('Movement: OK', entity.read(position));
ecs.dispose();
