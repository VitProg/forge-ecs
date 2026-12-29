import { all, component, createWorld, none, tag } from '../src/index.js';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Velocity = component(() => {
    return { x: 0, y: 0 };
});
const Dead = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity)
    .tag(Dead);
ecs.systems.addUpdate((dt) => {
    ecs.query(all(Position, Velocity), none(Dead))
        .forEach((entity) => {
            const p = entity.ref(Position);
            const v = entity.read(Velocity);

            p.x += v.x * dt;
            p.y += v.y * dt;
        });
});
ecs.initialize();

const entity = ecs.newEntity()
    .set(Position, { x: 10, y: 20 })
    .set(Velocity, { x: 2, y: 0 });

ecs.update(0.5);

if (entity.read(Position).x !== 11) {
    throw new Error('Movement failed');
}

console.log('movement: system update and component mutation');
ecs.dispose();
