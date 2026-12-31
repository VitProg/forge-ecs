import {
    F64,
    component,
    createFeature,
    createWorld,
    numericComponent,
    tag,
} from '@forge-ecs/core';
import type { Entity, EntityGID } from '@forge-ecs/core';
import { Container, Sprite } from 'pixi.js';
import {
    createPixiCreateSystem,
    createPixiFeature,
    createPixiSyncSystem,
    createPointerSelectionGesture,
    PixiSelectionClearRequest,
    PixiSelectionRequest,
    PixiView,
    PixiVisible,
    PixiVisual,
    setPixiVisual,
    type PixiFeatureOptions,
    type PixiSelectionClearRequestData,
    type PixiSelectionRequestData,
} from '@forge-ecs/pixi';

const Position = numericComponent({ x: F64, y: F64 });
const Rotation = numericComponent({ angle: F64 });
const Selected = tag();
const stage = new Container();
const ecs = createWorld();

const applicationTypes = createFeature({
    registerTypes(world) {
        world.types.component(Position)
            .component(Rotation)
            .tag(Selected);
    },
});

ecs.features.add(applicationTypes);
ecs.features.add(
    createPixiFeature({
        parent: stage,
        position: Position,
        rotation: Rotation,
    }),
);
ecs.systems.addEventReceiver(PixiSelectionRequest, (request, world) => {
    const selected = world.resolve(request.target);

    selected?.setTag(Selected);
});
ecs.systems.addEventReceiver(PixiSelectionClearRequest, () => {
    return undefined;
});
ecs.initialize();

const entity = ecs
    .newEntity()
    .set(Position, { x: 1, y: 2 })
    .set(Rotation, { angle: 0.5 });

setPixiVisual(entity, (_current, scope) => {
    const sprite = new Sprite();

    scope.track(sprite);

    return sprite;
});
entity.set(PixiVisible, { visible: true });
entity.ref(Position).x += 1;
entity.gid satisfies EntityGID;
const root: Container | Sprite | undefined = entity.read(PixiView).root;
const visible = entity.read(PixiVisible).visible;
const selection: PixiSelectionRequestData = { target: entity.gid };
const clearedSelection: PixiSelectionClearRequestData = {};
const options: PixiFeatureOptions = {
    parent: stage,
    position: Position,
    rotation: Rotation,
    selection: {
        gesture: { mode: 'tap', movementThresholdPx: 5 },
        backgroundTarget: stage,
    },
};
const pointerGesture = createPointerSelectionGesture(5);
const createSystem = createPixiCreateSystem(stage);
const syncSystem = createPixiSyncSystem((current) => {
    const position = current.tryGet(Position);

    return position ? { x: position.x, y: position.y } : undefined;
});

// @ts-expect-error Pixi selection payloads require an exact ECS entity identity.
const invalidSelection: PixiSelectionRequestData = { target: entity.id };
// @ts-expect-error createPixiFeature requires a position component or explicit custom reader.
const invalidFeature = createPixiFeature({ parent: stage });
const BadPosition = component(() => {
    return { x: 0 };
});
// @ts-expect-error a 2D position component must provide both x and y numeric properties.
const badBinding = createPixiFeature({ parent: stage, position: BadPosition });

void createSystem;
void syncSystem;
void root;
void pointerGesture;
void visible;
void selection;
void clearedSelection;
void invalidSelection;
void invalidFeature;
void badBinding;
