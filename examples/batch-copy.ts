import { all, component, createWorld, tag } from '../src/index.js';

const Position = component(() => {
    return { x: 0 };
});
const Label = component(() => {
    return { value: '' };
});
const Ready = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .component(Label)
    .tag(Ready);
ecs.initialize();
const source = ecs
    .newEntity()
    .setMany([Position, { x: 6 }], [Label, { value: 'source' }]);
const copied = ecs.newEntity()
    .addMany(Position)
    .copyFrom(source, Position, Label);
const cloned = source.clone(Position, Label);
const targets = [source, copied, cloned];
const batch = ecs.query(all(Position));

if (batch.count() !== 3 || batch.setTag(Ready) !== 3) {
    throw new Error('Batch tag operation failed');
}

if (batch.set(Position, { x: 9 }) !== 3) {
    throw new Error('Batch set failed');
}

if (
    targets.some((entity) => {
        return entity.read(Position).x !== 9;
    })
) {
    throw new Error('Copy/batch data mismatch');
}

if (
    ecs.query(all(Ready))
        .delete(Label) !== 3 ||
    targets.some((entity) => {
        return entity.has(Label);
    })
) {
    throw new Error('Batch delete failed');
}

if (
    ecs.query(all(Position))
        .destroy() !== 3 ||
    ecs.entityCount !== 0
) {
    throw new Error('Snapshot batch destroy failed');
}

ecs.dispose();
console.log('batch-copy: setMany, copy/clone, query batch operations');
