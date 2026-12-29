import { FeatureBase, component, createWorld } from '@forge-ecs/core';
import type { World } from '@forge-ecs/core';

const Started = component(() => {
    return { value: false };
});

class StartupFeature extends FeatureBase {
    override registerTypes(world: World): void {
        world.types.component(Started);
    }

    override registerSystems(world: World): void {
        world.systems.addCallOnce((current) => {
            current.newEntity()
                .set(Started, { value: true });
        });
    }
}
const ecs = createWorld();

ecs.features.add(new StartupFeature());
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
