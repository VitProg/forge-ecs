import { all, component, createWorld } from '@forge-ecs/core';
import type { Entity, World } from '@forge-ecs/core';
import { Application, Graphics } from 'pixi.js';
import { ContactsTransition, createContactsFeature } from '@forge-ecs/contacts/ecs';
import type {
    ContactsCollectResult,
    ContactsNarrowphaseResult,
} from '@forge-ecs/contacts/ecs';
import { createPixiFeature, PixiVisible, setPixiVisual } from '@forge-ecs/pixi';
import { circlesOverlap } from '@forge-ecs/contacts/geometry-2d';

interface PositionData {
    x: number;
    y: number;
}

interface VelocityData {
    x: number;
    y: number;
}

interface RadiusData {
    value: number;
}

const Position = component<PositionData>(() => {
    return { x: 0, y: 0 };
});
const Velocity = component<VelocityData>(() => {
    return { x: 0, y: 0 };
});
const CircleRadius = component<RadiusData>(() => {
    return { value: 32 };
});
const app = new Application();
const canvasHost = document.querySelector<HTMLElement>('#canvas');
const status = document.querySelector<HTMLElement>('#status');

if (!canvasHost || !status) {
    throw new Error('The Pixi Contacts example host elements are missing.');
}

await app.init({
    background: '#101827',
    antialias: true,
    autoDensity: true,
    resolution: Math.min(globalThis.devicePixelRatio || 1, 2),
    resizeTo: canvasHost,
});
canvasHost.appendChild(app.canvas);

const world = createWorld();

world.types.component(Velocity)
    .component(CircleRadius);
const fixedStep = 1 / 60;
const contactFeature = createContactsFeature({
    order: 20,
    collect: collectCircleContacts,
});

world.systems.addFixed(
    (dtSeconds, ecs) => {
        ecs.query(all(Position, Velocity, CircleRadius))
            .forEach((entity) => {
                const position = entity.ref(Position);
                const velocity = entity.read(Velocity);
                const radius = entity.read(CircleRadius).value;

                position.x += velocity.x * dtSeconds;
                position.y += velocity.y * dtSeconds;

                if (position.x < radius || position.x > app.screen.width - radius) {
                    position.x = Math.min(
                        app.screen.width - radius,
                        Math.max(radius, position.x),
                    );
                    entity.ref(Velocity).x *= -1;
                }

                if (position.y < radius || position.y > app.screen.height - radius) {
                    position.y = Math.min(
                        app.screen.height - radius,
                        Math.max(radius, position.y),
                    );
                    entity.ref(Velocity).y *= -1;
                }
            });
    },
    0,
    { name: 'example.circle-movement' },
);

world.addFeature(
    createPixiFeature({
        parent: app.stage,
        position: Position,
        order: 0,
    }),
);
world.addFeature(contactFeature);
world.systems.addEventReceiver(ContactsTransition, (transition) => {
    status.textContent = `Contact ${transition.type} · entities ${transition.a.id} and ${transition.b.id}`;
});
world.initialize();

function createCircle(
    x: number,
    y: number,
    velocityX: number,
    velocityY: number,
    color: number,
) {
    const radius = 34;
    const entity = world.newEntity()
        .set(Position, { x, y })
        .set(Velocity, { x: velocityX, y: velocityY })
        .set(CircleRadius, { value: radius })
        .set(PixiVisible, { visible: true });

    setPixiVisual(entity, (_current, scope) => {
        const circle = new Graphics();

        circle.circle(0, 0, radius)
            .fill({ color, alpha: 0.35 });
        circle.circle(0, 0, radius)
            .stroke({ color, width: 3 });
        scope.track(circle);

        return circle;
    });
}

createCircle(app.screen.width * 0.35, app.screen.height * 0.5, 58, 0, 0x55d6aa);
createCircle(app.screen.width * 0.65, app.screen.height * 0.5, -58, 0, 0x62a8ff);

function collectCircleContacts(ecs: World): ContactsCollectResult {
    const circles: {
        readonly entity: Entity;
        readonly x: number;
        readonly y: number;
        readonly radius: number;
    }[] = [];

    ecs.query(all(Position, CircleRadius))
        .forEach((entity) => {
            const position = entity.read(Position);

            circles.push({
                entity,
                x: position.x,
                y: position.y,
                radius: entity.read(CircleRadius).value,
            });
        });

    const contacts: ContactsNarrowphaseResult[] = [];

    for (let first = 0; first < circles.length; first += 1) {
        const a = circles[first];

        if (!a) {
            continue;
        }

        for (let second = first + 1; second < circles.length; second += 1) {
            const b = circles[second];

            if (!b) {
                continue;
            }

            const circleA = { center: { x: a.x, y: a.y }, radius: a.radius };
            const circleB = { center: { x: b.x, y: b.y }, radius: b.radius };

            if (!circlesOverlap(circleA, circleB)) {
                continue;
            }

            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const distance = Math.hypot(dx, dy);
            const normal =
                distance > 0 ? { x: dx / distance, y: dy / distance } : { x: 1, y: 0 };
            const penetration = a.radius + b.radius - distance;

            contacts.push({
                a: a.entity.gid,
                b: b.entity.gid,
                geometry: {
                    normal,
                    point: {
                        x: a.x + normal.x * (a.radius - penetration * 0.5),
                        y: a.y + normal.y * (a.radius - penetration * 0.5),
                    },
                    penetration,
                },
            });
        }
    }

    return { complete: true, contacts };
}

let accumulator = 0;

app.ticker.add((ticker) => {
    accumulator += Math.min(ticker.deltaMS / 1000, 0.1);
    let steps = 0;

    while (accumulator >= fixedStep && steps < 5) {
        world.fixed(fixedStep);
        accumulator -= fixedStep;
        steps += 1;
    }

    if (steps === 5 && accumulator >= fixedStep) {
        accumulator = 0;
    }

    world.update(0);
    world.render(accumulator / fixedStep);
});

window.addEventListener('beforeunload', () => {
    world.dispose();
    app.destroy();
});
