import { Container } from 'pixi.js';
import { all, component, createWorld } from '@forge-ecs/core';
import { createPixiFeature, PixiView, PixiVisible, PixiVisual } from '@forge-ecs/pixi';

const Position = component(() => {
    return { x: 0, y: 0, angle: 0 };
});
const Rotation = component(() => {
    return { angle: 0 };
});
const stage = new Container();
const ecs = createWorld();

ecs.types.component(Position)
    .component(Rotation);

ecs.features.add(
    createPixiFeature({
        parent: stage,
        readTransform(entity) {
            const position = entity.tryGet(Position);
            const rotation = entity.tryGet(Rotation);

            if (!position) {
                return undefined;
            }

            return { x: position.x, y: position.y, rotation: rotation?.angle ?? 0 };
        },
    }),
);
ecs.initialize();

const view = new Container();
const entity = ecs.newEntity()
    .set(Position, { x: 4, y: 8, angle: 0.5 })
    .set(Rotation, { angle: 0.5 })
    .set(PixiVisible, { visible: false })
    .set(PixiVisual, {
        create: () => {
            return view;
        },
    });

ecs.render(0);

if (
    stage.children[0] !== view ||
    view.x !== 4 ||
    view.y !== 8 ||
    view.rotation !== 0.5 ||
    view.visible
) {
    throw new Error('Pixi view creation and sync failed.');
}

entity.ref(PixiVisible).visible = true;
ecs.render(0);

if (!view.visible) {
    throw new Error('Pixi visibility sync failed.');
}

entity.destroy();

if (stage.children.length !== 0 || !view.destroyed) {
    throw new Error('Entity deletion did not release its Pixi view.');
}

ecs.dispose();
console.log('pixi: view creation, transform, visibility, and entity cleanup');
