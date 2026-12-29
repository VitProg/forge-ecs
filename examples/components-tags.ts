import { all, component, createWorld, F32, numericComponent, tag } from '@forge-ecs/core';

const Profile = component(() => {
    return { label: 'new', score: 0 };
});
const Position = numericComponent({ x: F32, y: F32 });
const Selected = tag();
const ecs = createWorld();

ecs.types.component(Profile)
    .component(Position)
    .tag(Selected);
ecs.initialize();

const entity = ecs.newEntity()
    .set(Profile, { label: 'pilot', score: 7 })
    .set(Position, { x: 3, y: 5 })
    .setTag(Selected);

entity.ref(Profile).score++;

if (!entity.hasAll(Profile, Position, Selected) || entity.read(Profile).score !== 8) {
    throw new Error('Object component or tag contract failed');
}

const absent = ecs.newEntity();

if (absent.tryGet(Profile) !== undefined || absent.hasAny(Selected, Profile)) {
    throw new Error('Absent component lookup failed');
}

ecs.dispose();
console.log('components-tags: object and numeric data, presence-only tag');
