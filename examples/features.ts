import { createFeature, component, createWorld } from '@forge-ecs/core';

const Started = component(() => {
    return { value: false };
});

const StartupFeature = createFeature({
    registerTypes(ecs) {
        ecs.types.component(Started);
    },
    registerSystems(ecs) {
        ecs.systems.addCallOnce((current) => {
            current.newEntity()
                .set(Started, { value: true });
        });
    },
});

const ecs = createWorld();

ecs.features.add(StartupFeature);
ecs.initialize();

if (
    ecs.query()
        .count() !== 1 ||
    !ecs.query()
        .first()
        ?.read(Started).value
) {
    throw new Error('Feature bootstrap did not register types before one-shot systems');
}

ecs.dispose();
console.log('features: shared bootstrap registration and call-once system');
