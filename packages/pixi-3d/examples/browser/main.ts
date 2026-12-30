import {
    all,
    component,
    createFeature,
    createWorld,
    F64,
    numericComponent,
    tag,
} from '@forge-ecs/core';
import { CubeGeometry, FlatMaterial, Mesh3D, View3D } from '@pixi/3d';
import { Application } from 'pixi.js';
import {
    createPixi3DFeature,
    mapLogicalXYToWorldXZ,
    Pixi3DDynamic,
    Pixi3DVisual,
    Pixi3DVisible,
    setPixi3DVisible,
} from '@forge-ecs/pixi-3d';

const Position = numericComponent({ x: F64, y: F64, height: F64 });
const PreviousPosition = numericComponent({ x: F64, y: F64, height: F64 });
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
        readPose(entity) {
            const position = entity.tryGet(Position);
            const heading = entity.tryGet(Heading);

            return position
                ? {
                      x: position.x,
                      y: position.y,
                      height: position.height,
                      yaw: -(heading?.angle ?? 0),
                  }
                : undefined;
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
world.systems.addUpdate((dt, ecs) => {
    ecs.query(all(Position, PreviousPosition, Velocity))
        .forEach((entity) => {
            const current = entity.ref(Position);
            const previous = entity.ref(PreviousPosition);
            const velocity = entity.read(Velocity);

            previous.x = current.x;
            previous.y = current.y;
            previous.height = current.height;
            current.x += velocity.x * dt;
            current.y += velocity.y * dt;
        });
});
world.initialize();

const geometry = new CubeGeometry();
const material = new FlatMaterial({ baseColor: '#49d5a4' });

for (let index = 0; index < 8; index++) {
    const entity = world.newEntity()
        .set(Position, { x: index * 1.8 - 6.3, y: 0, height: 0 })
        .set(PreviousPosition, { x: index * 1.8 - 6.3, y: 0, height: 0 })
        .set(Heading, { angle: 0 })
        .set(Velocity, { x: (index % 2 === 0 ? 1 : -1) * 0.4, y: 0.2 })
        .set(Pixi3DVisual, {
            create: () => {
                const mesh = new Mesh3D({ geometry, material, eventMode: 'static' });

                mesh.on('pointerdown', () => {
                    world.query(all(Selected))
                        .forEach((selected) => {
                            return selected.delete(Selected);
                        });
                    entity.setTag(Selected);
                    status.textContent = `Selected entity ${entity.id}`;
                });

                return mesh;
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
});
