import { all, component, createWorld } from '@forge-ecs/core';
import { Container3D, CubeGeometry, FlatMaterial, Mesh3D } from '@pixi/3d';
import {
    createPixi3DFeature,
    Pixi3DView,
    Pixi3DVisual,
    setPixi3DVisual,
} from '@forge-ecs/pixi-3d';

const Position = component(
    () => {
        return { x: 0, y: 0 };
    },
    { name: 'example.position', stableId: '@forge-ecs/pixi-3d/example-position@1' },
);
const VisualPrefab = component(
    () => {
        return { prefabId: 'block' };
    },
    {
        name: 'example.visual-prefab',
        stableId: '@forge-ecs/pixi-3d/example-visual-prefab@1',
    },
);
const parent = new Container3D();
const world = createWorld();
const geometry = new CubeGeometry();
const material = new FlatMaterial({ baseColor: '#49d5a4' });

world.types.component(VisualPrefab);
world.features.add(
    createPixi3DFeature({
        parent,
        position: Position,
        plane: 'xz',
    }),
);
world.initialize();

const prefabFactories = {
    block() {
        return new Mesh3D({ geometry, material });
    },
};
const entity = world.newEntity()
    .set(Position, { x: 2, y: 4 })
    .set(VisualPrefab, { prefabId: 'block' });

function rebindVisuals() {
    world.query(all(Position, VisualPrefab))
        .forEach((current) => {
            const prefabId = current.read(VisualPrefab).prefabId;
            const factory = prefabFactories[prefabId as keyof typeof prefabFactories];

            if (!factory) {
                throw new Error(`Unknown Pixi 3D prefab '${prefabId}'.`);
            }

            setPixi3DVisual(current, factory);
        });
}

function saveLogicalSnapshot() {
    world.query(all(Pixi3DView))
        .forEach((current) => {
            current.delete(Pixi3DView);
        });
    world.query(all(Pixi3DVisual))
        .forEach((current) => {
            current.delete(Pixi3DVisual);
        });

    return world.save();
}

rebindVisuals();
world.render(0);
const originalRoot = entity.read(Pixi3DView).root;

if (
    !originalRoot ||
    !(originalRoot instanceof Mesh3D) ||
    parent.children[0] !== originalRoot ||
    originalRoot.position.x !== 2 ||
    originalRoot.position.z !== 4 ||
    originalRoot.geometry !== geometry ||
    originalRoot.material !== material
) {
    throw new Error('Pixi 3D view creation and XY-to-XZ sync failed.');
}

const snapshot = saveLogicalSnapshot();

if (
    !originalRoot.destroyed ||
    originalRoot.listenerCount('pointerdown') !== 0 ||
    material.destroyed ||
    parent.children.length !== 0
) {
    throw new Error('Saving logical data must clean only runtime Pixi 3D views.');
}

world.load(snapshot);
rebindVisuals();
world.render(0);
const restoredEntity = world.query(all(Position, VisualPrefab))
    .first();
const restoredRoot = restoredEntity?.read(Pixi3DView).root;

if (
    !restoredEntity ||
    !restoredRoot ||
    !(restoredRoot instanceof Mesh3D) ||
    restoredRoot === originalRoot ||
    parent.children[0] !== restoredRoot ||
    restoredRoot.position.x !== 2 ||
    restoredRoot.position.z !== 4 ||
    restoredRoot.geometry !== geometry ||
    restoredRoot.material !== material ||
    material.destroyed
) {
    throw new Error('Pixi 3D roots must be rebound after loading logical data.');
}

restoredEntity.destroy();
world.dispose();

if (material.destroyed) {
    throw new Error('View cleanup must preserve application-owned 3D resources.');
}

geometry.destroy();
material.destroy();
parent.destroy();
console.log('pixi-3d: explicit prefab rebind recreates direct roots after snapshot load');
