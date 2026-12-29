import { component, createWorld } from '../src/index.js';

const Position = component(() => {
    return { x: 0 };
});
const ecs = createWorld();

ecs.types.component(Position);
ecs.initialize();

const first = ecs.newEntity()
    .set(Position, { x: 4 });
const savedGid = first.gid;

if (ecs.resolve(savedGid) !== first || !first.isAlive) {
    throw new Error('Entity GID did not resolve in its world');
}

first.destroy();
const replacement = ecs.newEntity()
    .set(Position, { x: 8 });

if (replacement.id !== first.id || replacement.generation === first.generation) {
    throw new Error('Reused entity slot did not advance generation');
}

if (ecs.resolve(savedGid) !== undefined || first.isAlive) {
    throw new Error('A stale GID or entity became live again');
}

ecs.dispose();
console.log('basics: typed registration, GID resolution, generation reuse');
