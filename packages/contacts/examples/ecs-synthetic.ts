import { all, component, createWorld } from '@forge-ecs/core';
import type { Entity, World } from '@forge-ecs/core';
import { createContactsFeature, ContactsTransition } from '@forge-ecs/contacts/ecs';
import type {
    ContactsCollectResult,
    ContactsNarrowphaseResult,
} from '@forge-ecs/contacts/ecs';

interface PositionData {
    x: number;
    y: number;
}
interface RadiusData {
    value: number;
}

const Position = component<PositionData>(() => ({ x: 0, y: 0 }));
const CircleRadius = component<RadiusData>(() => ({ value: 1 }));
const world = createWorld();
world.types.component(Position).component(CircleRadius);

world.addFeature(createContactsFeature({ order: 20, collect: collectCircleContacts }));
world.systems.addEventReceiver(ContactsTransition, (transition) => {
    console.log(`contact ${transition.type}: ${transition.a.id} -> ${transition.b.id}`);
});
world.initialize();

const first = world
    .newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(CircleRadius, { value: 1 });
const second = world
    .newEntity()
    .set(Position, { x: 1.5, y: 0 })
    .set(CircleRadius, { value: 1 });
step();
second.ref(Position).x = 4;
step();
world.dispose();

function collectCircleContacts(ecs: World): ContactsCollectResult {
    const circles: { entity: Entity; x: number; y: number; radius: number }[] = [];
    ecs.query(all(Position, CircleRadius)).forEach((entity) => {
        const position = entity.read(Position);
        circles.push({
            entity,
            x: position.x,
            y: position.y,
            radius: entity.read(CircleRadius).value,
        });
    });

    const contacts: ContactsNarrowphaseResult[] = [];
    for (let firstIndex = 0; firstIndex < circles.length; firstIndex += 1) {
        const a = circles[firstIndex]!;
        for (
            let secondIndex = firstIndex + 1;
            secondIndex < circles.length;
            secondIndex += 1
        ) {
            const b = circles[secondIndex]!;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const distance = Math.hypot(dx, dy);
            const penetration = a.radius + b.radius - distance;
            if (penetration < 0) continue;

            const normal =
                distance > 0 ? { x: dx / distance, y: dy / distance } : { x: 1, y: 0 };
            contacts.push({
                a: a.entity.gid,
                b: b.entity.gid,
                geometry: {
                    normal,
                    point: {
                        x: a.x + normal.x * (a.radius - penetration / 2),
                        y: a.y + normal.y * (a.radius - penetration / 2),
                    },
                    penetration,
                },
            });
        }
    }
    return { complete: true, contacts };
}

function step(): void {
    world.fixed(1 / 60);
    world.update(0);
}
