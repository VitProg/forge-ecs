import { Container } from 'pixi.js';
import { all, component, createWorld } from '@forge-ecs/core';
import { createPixiFeature, PixiView, PixiVisual, setPixiVisual } from '@forge-ecs/pixi';

const Position = component(
    () => {
        return { x: 0, y: 0 };
    },
    { name: 'example.position', stableId: '@forge-ecs/pixi/example-position@1' },
);
const VisualPrefab = component(
    () => {
        return { prefabId: 'marker' };
    },
    {
        name: 'example.visual-prefab',
        stableId: '@forge-ecs/pixi/example-visual-prefab@1',
    },
);
const stage = new Container();
const world = createWorld();

world.types.component(VisualPrefab);
world.features.add(
    createPixiFeature({
        parent: stage,
        position: Position,
    }),
);
world.initialize();

const prefabFactories = {
    marker() {
        return new Container();
    },
};
const entity = world.newEntity()
    .set(Position, { x: 4, y: 8 })
    .set(VisualPrefab, { prefabId: 'marker' });

function rebindVisuals() {
    world.query(all(Position, VisualPrefab))
        .forEach((current) => {
            const prefabId = current.read(VisualPrefab).prefabId;
            const factory = prefabFactories[prefabId as keyof typeof prefabFactories];

            if (!factory) {
                throw new Error(`Unknown Pixi prefab '${prefabId}'.`);
            }

            setPixiVisual(current, factory);
        });
}

function saveLogicalSnapshot() {
    world.query(all(PixiView))
        .forEach((current) => {
            current.delete(PixiView);
        });
    world.query(all(PixiVisual))
        .forEach((current) => {
            current.delete(PixiVisual);
        });

    return world.save();
}

rebindVisuals();
world.render(0);
const originalView = entity.read(PixiView).root;

if (
    !originalView ||
    stage.children[0] !== originalView ||
    originalView.x !== 4 ||
    originalView.y !== 8
) {
    throw new Error('Pixi view creation and sync failed.');
}

const snapshot = saveLogicalSnapshot();

if (!originalView.destroyed || stage.children.length !== 0) {
    throw new Error('Saving logical data must release runtime Pixi views first.');
}

world.load(snapshot);
rebindVisuals();
world.render(0);
const restoredEntity = world.query(all(Position, VisualPrefab))
    .first();
const restoredView = restoredEntity?.read(PixiView).root;

if (
    !restoredEntity ||
    !restoredView ||
    restoredView === originalView ||
    stage.children[0] !== restoredView ||
    restoredView.x !== 4 ||
    restoredView.y !== 8
) {
    throw new Error(
        'Pixi views must be rebound and recreated after loading logical data.',
    );
}

restoredEntity.destroy();
world.dispose();
console.log('pixi: explicit prefab rebind recreates runtime views after snapshot load');
