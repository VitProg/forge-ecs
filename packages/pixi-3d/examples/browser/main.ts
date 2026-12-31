import {
    all,
    component,
    createFeature,
    createWorld,
    F64,
    numericComponent,
    tag,
} from '@forge-ecs/core';
import { CubeGeometry, FlatMaterial, Mesh3D, PlaneGeometry, View3D } from '@pixi/3d';
import { Application } from 'pixi.js';
import {
    createPixi3DFeature,
    Pixi3DDynamic,
    Pixi3DSelectionClearRequest,
    Pixi3DSelectionRequest,
    Pixi3DVisual,
    Pixi3DVisible,
    setPixi3DVisible,
} from '@forge-ecs/pixi-3d';

const Position = numericComponent({ x: F64, y: F64 });
const PreviousPosition = numericComponent({ x: F64, y: F64 });
const Height = numericComponent({ height: F64 });
const PreviousHeight = numericComponent({ height: F64 });
const Heading = component(() => {
    return { angle: 0 };
});
const Velocity = numericComponent({ x: F64, y: F64 });
const Selected = tag({ name: 'Selected' });
const app = new Application();
const renderAlpha = 0.5;
const host = document.querySelector<HTMLElement>('#canvas');
const status = document.querySelector<HTMLSpanElement>('#status');

if (!host || !status) {
    throw new Error('The Pixi 3D example host elements are missing.');
}

await app.init({
    background: '#101828',
    antialias: true,
    autoDensity: true,
    resolution: Math.min(globalThis.devicePixelRatio || 1, 2),
    resizeTo: host,
});
host.appendChild(app.canvas);

const view = new View3D({ autoResize: true });

view.camera.position.set(8, 9, 12);
view.camera.lookAt({ x: 0, y: 0, z: 0 });
app.stage.addChild(view);

const geometry = new CubeGeometry();
const material = new FlatMaterial({ baseColor: '#49d5a4' });
const backgroundGeometry = new PlaneGeometry({ width: 24, height: 24 });
const backgroundMaterial = new FlatMaterial({ baseColor: '#24324a' });
const backgroundTarget = new Mesh3D({
    geometry: backgroundGeometry,
    material: backgroundMaterial,
    eventMode: 'static',
});

backgroundTarget.rotation.x = -Math.PI / 2;
backgroundTarget.position.y = -0.75;
view.root.addChild(backgroundTarget);

const world = createWorld();

world.features.add(
    createFeature({
        registerTypes(ecs) {
            ecs.types
                .component(Position)
                .component(PreviousPosition)
                .component(Heading)
                .component(Velocity)
                .tag(Selected);
        },
    }),
);
world.features.add(
    createPixi3DFeature({
        parent: view.root,
        position: Position,
        plane: 'xz',
        rotation: Heading,
        height: Height,
        previousPosition: PreviousPosition,
        previousRotation: Heading,
        previousHeight: PreviousHeight,
        selection: {
            gesture: { mode: 'tap', movementThresholdPx: 5 },
            backgroundTarget,
        },
    }),
);
world.systems.addEventReceiver(Pixi3DSelectionRequest, (request, ecs) => {
    ecs.query(all(Selected))
        .forEach((selected) => {
            selected.delete(Selected);
        });
    const entity = ecs.resolve(request.target);

    if (!entity) {
        status.textContent = 'Selection target no longer exists.';

        return;
    }

    entity.setTag(Selected);
    status.textContent = `Selected entity ${request.target.id}, generation ${request.target.generation}`;
});
world.systems.addEventReceiver(Pixi3DSelectionClearRequest, (_request, ecs) => {
    ecs.query(all(Selected))
        .forEach((selected) => {
            return selected.delete(Selected);
        });
    status.textContent = 'Selection cleared.';
});
world.systems.addUpdate((dt, ecs) => {
    ecs.query(all(Position, PreviousPosition, Velocity))
        .forEach((entity) => {
            const current = entity.ref(Position);
            const previous = entity.ref(PreviousPosition);
            const velocity = entity.read(Velocity);

            previous.x = current.x;
            previous.y = current.y;
            entity.ref(PreviousHeight).height = entity.read(Height).height;
            current.x += velocity.x * dt;
            current.y += velocity.y * dt;
        });
});
world.initialize();

for (let index = 0; index < 8; index++) {
    const entity = world.newEntity()
        .set(Position, { x: index * 1.8 - 6.3, y: 0 })
        .set(PreviousPosition, { x: index * 1.8 - 6.3, y: 0 })
        .set(Height, { height: 0 })
        .set(PreviousHeight, { height: 0 })
        .set(Heading, { angle: 0 })
        .set(Velocity, { x: (index % 2 === 0 ? 1 : -1) * 0.4, y: 0.2 })
        .set(Pixi3DVisual, {
            create: () => {
                return new Mesh3D({ geometry, material });
            },
        })
        .setTag(Pixi3DDynamic);
}

app.ticker.add((ticker) => {
    world.update(ticker.deltaMS / 1000);
    world.render(renderAlpha);
});

window.addEventListener('keydown', (event) => {
    if (event.key === 'v') {
        world.query(all(Selected))
            .forEach((entity) => {
                const visible = entity.has(Pixi3DVisible)
                    ? !entity.read(Pixi3DVisible).visible
                    : false;

                setPixi3DVisible(entity, visible);
            });
    }

    if (event.key === 'Delete') {
        world.query(all(Selected))
            .forEach((entity) => {
                return entity.destroy();
            });
    }
});

window.addEventListener('beforeunload', () => {
    world.dispose();
    view.destroy();
    app.destroy();
    geometry.destroy();
    material.destroy();
    backgroundGeometry.destroy();
    backgroundMaterial.destroy();
});
