import { component, createWorld } from '@forge-ecs/core';
import { Container3D, Mesh3D } from '@pixi/3d';
import {
    createPixi3DFeature,
    mapLogicalXYToWorldXZ,
    Pixi3DDynamic,
    Pixi3DVisual,
} from '@forge-ecs/pixi-3d';

const Position = component(() => {
    return { x: 0, y: 0, height: 0, yaw: 0 };
});
const PreviousPosition = component(() => {
    return { x: 0, y: 0, height: 0, yaw: 0 };
});
const stage = new Container3D();
const world = createWorld();
let renderAlpha = 1;

world.types.component(Position)
    .component(PreviousPosition);
world.features.add(
    createPixi3DFeature({
        parent: stage,
        readPose(entity) {
            return entity.tryGet(Position);
        },
        readPreviousPose(entity) {
            return entity.tryGet(PreviousPosition);
        },
        getAlpha: () => {
            return renderAlpha;
        },
        mapPose: mapLogicalXYToWorldXZ,
    }),
);
world.initialize();

const mesh = new Mesh3D();
const entity = world.newEntity()
    .set(Position, { x: 2, y: 4, height: 0, yaw: 0 })
    .set(PreviousPosition, { x: 2, y: 4, height: 0, yaw: 0 })
    .set(Pixi3DVisual, {
        create: () => {
            return mesh;
        },
    })
    .setTag(Pixi3DDynamic);

renderAlpha = 0.5;
world.render(0);
entity.ref(Position).x = 6;
renderAlpha = 0.25;
world.render(0);

if (mesh.position.x !== 3 || mesh.position.z !== 4) {
    throw new Error('Pixi3D interpolated world XZ position failed.');
}

world.dispose();
stage.destroy();
console.log('pixi-3d: direct root lifecycle, interpolation, and world XZ mapping');
