import { component, createWorld } from '@forge-ecs/core';
import type { Entity, EntityGID } from '@forge-ecs/core';
import { BatchedMesh3D, Container3D, Mesh3D } from '@pixi/3d';
import { createPointerSelectionGesture } from '@forge-ecs/pixi/pointer-selection';
import {
    createPixi3DBatchSlotPool,
    createPixi3DFeature,
    interpolatePixi3DPose,
    mapLogicalXYToWorldXZ,
    planarAngleToYaw,
    Pixi3DBatchSlot,
    Pixi3DDynamic,
    Pixi3DSelectionClearRequest,
    Pixi3DSelectionRequest,
    Pixi3DVisible,
    Pixi3DView,
    Pixi3DVisual,
    setPixi3DBatchSlot,
    setPixi3DVisible,
    setPixi3DVisual,
    type Pixi3DBatchSlotLease,
    type Pixi3DFeatureOptions,
    type Pixi3DMapPose,
    type Pixi3DPose,
} from '@forge-ecs/pixi-3d';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Rotation = component(() => {
    return { angle: 0 };
});
const stage = new Container3D();
const batch = new BatchedMesh3D({ size: 2 });
const pool = createPixi3DBatchSlotPool(batch);
const world = createWorld();

world.types.component(Position)
    .component(Rotation);
world.features.add(
    createPixi3DFeature({
        parent: stage,
        position: Position,
        plane: 'xz',
        rotation: Rotation,
        previousPosition: Position,
        selection: {
            gesture: { mode: 'tap', movementThresholdPx: 5 },
            backgroundTarget: stage,
        },
    }),
);
world.systems.addEventReceiver(Pixi3DSelectionRequest, (request, ecs) => {
    const target = ecs.resolve(request.target);

    if (target) {
        target.has(Pixi3DDynamic);
    }
});
world.systems.addEventReceiver(Pixi3DSelectionClearRequest, () => {
    return undefined;
});
world.initialize();

const entity = world.newEntity()
    .set(Position, { x: 1, y: 2 })
    .set(Rotation, { angle: Math.PI / 2 });
const mesh: Mesh3D | Container3D = new Mesh3D();
const pointerGesture = createPointerSelectionGesture(5);

setPixi3DVisual(entity, () => {
    return mesh;
});
const lease: Pixi3DBatchSlotLease | undefined = pool.allocate();

if (lease) {
    setPixi3DBatchSlot(entity, lease);
}

setPixi3DVisible(entity, false);
entity.has(Pixi3DDynamic);
const view: Container3D | Mesh3D | undefined = entity.read(Pixi3DView).root;
const yaw: number = planarAngleToYaw(Math.PI / 2);
const request: Pixi3DPose = interpolatePixi3DPose(
    { x: 0, y: 0, yaw: Math.PI - 0.1 },
    { x: 1, y: 2, yaw: -Math.PI + 0.1 },
    0.5,
);
const adapter: Pixi3DMapPose = mapLogicalXYToWorldXZ;
const options: Pixi3DFeatureOptions = {
    parent: stage,
    position: Position,
    plane: 'xz',
    rotation: Rotation,
};
const identity: EntityGID = entity.gid;

// @ts-expect-error a 3D world position must specify x, y, and z.
const invalidMap: Pixi3DMapPose = () => {
    return { x: 1, y: 2 };
};
const invalidFeature = createPixi3DFeature({
    parent: stage,
    // @ts-expect-error logical XY bindings require the explicit XZ plane mapping.
    position: Position,
});
const Position3D = component(() => {
    return { x: 0, y: 0, z: 0 };
});
const QuaternionRotation = component(() => {
    return { x: 0, y: 0, z: 0, w: 1 };
});

createPixi3DFeature({
    parent: stage,
    position: Position3D,
    rotation: QuaternionRotation,
});
const BadPosition3D = component(() => {
    return { x: 0, y: 0 };
});
// @ts-expect-error a 3D position component must provide numeric x, y, and z.
const bad3DBinding = createPixi3DFeature({ parent: stage, position: BadPosition3D });
// @ts-expect-error the 2D Container type is not accepted as a Container3D.
const wrongRoot: Container3D =
    new Container3D() as unknown as import('pixi.js').Container;

void yaw;
void request;
void options;
void invalidMap;
void invalidFeature;
void bad3DBinding;
void wrongRoot;
void pointerGesture;
