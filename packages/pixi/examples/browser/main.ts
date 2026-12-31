import {
    all,
    createFeature,
    createWorld,
    F64,
    numericComponent,
    tag,
    type EntityGID,
} from '@forge-ecs/core';
import { Application, Sprite, Texture } from 'pixi.js';
import {
    createPixiFeature,
    PixiSelectionClearRequest,
    PixiSelectionRequest,
    PixiVisible,
    PixiVisual,
} from '@forge-ecs/pixi';

const Position = numericComponent({ x: F64, y: F64 });
const Rotation = numericComponent({ angle: F64 });
const Velocity = numericComponent({ x: F64, y: F64 });
const Selected = tag({ name: 'Selected' });
const app = new Application();
const world = createWorld();
const status = document.querySelector<HTMLSpanElement>('#status');
const canvasHost = document.querySelector<HTMLElement>('#canvas');

if (!status || !canvasHost) {
    throw new Error('The Pixi example host elements are missing.');
}

await app.init({
    background: '#111827',
    antialias: true,
    resolution: Math.min(globalThis.devicePixelRatio || 1, 2),
    autoDensity: true,
    resizeTo: canvasHost,
});
canvasHost.appendChild(app.canvas);
app.stage.eventMode = 'static';
app.stage.hitArea = app.screen;

world.features.add(
    createFeature({
        registerTypes(ecs) {
            ecs.types
                .component(Position)
                .component(Rotation)
                .component(Velocity)
                .tag(Selected);
        },
    }),
);
world.features.add(
    createPixiFeature({
        parent: app.stage,
        position: Position,
        rotation: Rotation,
        selection: {
            gesture: { mode: 'tap', movementThresholdPx: 5 },
            backgroundTarget: app.stage,
        },
    }),
);
world.systems.addUpdate((dt, ecs) => {
    ecs.query(all(Position, Velocity))
        .forEach((entity) => {
            const position = entity.ref(Position);
            const velocity = entity.read(Velocity);

            position.x += velocity.x * dt;
            position.y += velocity.y * dt;

            if (position.x < 32) {
                position.x += app.screen.width - 64;
            }

            if (position.x > app.screen.width - 32) {
                position.x -= app.screen.width - 64;
            }

            if (position.y < 32) {
                position.y += app.screen.height - 64;
            }

            if (position.y > app.screen.height - 32) {
                position.y -= app.screen.height - 64;
            }
        });
});
world.systems.addEventReceiver(PixiSelectionRequest, (request, ecs) => {
    ecs.query(all(Selected))
        .forEach((selected) => {
            selected.delete(Selected);
        });

    const entity = ecs.resolve(request.target);

    if (!entity) {
        return;
    }

    entity.setTag(Selected);
    status.textContent = `Selected entity ${request.target.id}, generation ${request.target.generation}`;
});
world.systems.addEventReceiver(PixiSelectionClearRequest, (_request, ecs) => {
    ecs.query(all(Selected))
        .forEach((selected) => {
            return selected.delete(Selected);
        });
    status.textContent = 'Selection cleared.';
});
world.initialize();

function spawnSprite(
    x = 80 + Math.random() * Math.max(1, app.screen.width - 160),
    y = 80 + Math.random() * Math.max(1, app.screen.height - 160),
) {
    const entity = world.newEntity()
        .set(Position, { x, y })
        .set(Rotation, { angle: 0 })
        .set(Velocity, { x: (Math.random() - 0.5) * 90, y: (Math.random() - 0.5) * 90 })
        .set(PixiVisible, { visible: true })
        .set(PixiVisual, {
            create: () => {
                const sprite = new Sprite(Texture.WHITE);

                sprite.anchor.set(0.5);
                sprite.width = 46;
                sprite.height = 46;
                sprite.tint = Math.floor(Math.random() * 0xffffff);

                return sprite;
            },
        });

    return entity;
}

for (let index = 0; index < 12; index++) {
    spawnSprite(80 + (index % 4) * 110, 75 + Math.floor(index / 4) * 110);
}

const spawnButton = document.querySelector<HTMLButtonElement>('#spawn');
const moveButton = document.querySelector<HTMLButtonElement>('#move');
const visibleButton = document.querySelector<HTMLButtonElement>('#visible');
const deleteButton = document.querySelector<HTMLButtonElement>('#delete');

spawnButton?.addEventListener('click', () => {
    spawnSprite();
});

moveButton?.addEventListener('click', () => {
    world.query(all(Velocity))
        .forEach((entity) => {
            const velocity = entity.ref(Velocity);

            velocity.x =
                velocity.x === 0 && velocity.y === 0 ? (Math.random() - 0.5) * 90 : 0;
            velocity.y = velocity.x === 0 ? 0 : (Math.random() - 0.5) * 90;
        });
});

visibleButton?.addEventListener('click', () => {
    world.query(all(Selected, PixiVisible))
        .forEach((entity) => {
            entity.ref(PixiVisible).visible = !entity.read(PixiVisible).visible;
        });
});

deleteButton?.addEventListener('click', () => {
    const selected = world.query(all(Selected))
        .first();

    if (!selected) {
        status.textContent = 'Select a sprite before deleting it.';

        return;
    }

    const deleted: EntityGID = selected.gid;

    selected.destroy();
    status.textContent = `Deleted entity ${deleted.id}.`;
});

app.ticker.add((ticker) => {
    const dt = Math.min(ticker.deltaMS / 1000, 0.05);

    world.update(dt);
    world.render(dt);
});

window.addEventListener('beforeunload', () => {
    world.dispose();
    app.destroy();
});
