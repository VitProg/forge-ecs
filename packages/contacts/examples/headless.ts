import { ContactTracker, sweepCircleCircle } from '@forge-ecs/contacts';
import type { ContactGeometry, ContactGid } from '@forge-ecs/contacts';

const world = Symbol('headless-contact-example');
const bullet: ContactGid = { world, epoch: 0, id: 2, generation: 0 };
const target: ContactGid = { world, epoch: 0, id: 7, generation: 1 };
const tracker = new ContactTracker();
const geometry: ContactGeometry = {
    normal: { x: 1, y: 0 },
    point: { x: 4, y: 0 },
    penetration: 0,
};

tracker.beginFrame(1 / 60);
tracker.submit(bullet, target, geometry);
printCommitted(tracker.endFrame().events);

tracker.beginFrame(1 / 60);
tracker.submit(bullet, target, geometry);
printCommitted(tracker.endFrame().events);

tracker.beginFrame(1 / 60);
printCommitted(tracker.endFrame().events);

const sweep = sweepCircleCircle(
    { center: { x: 0, y: 0 }, radius: 0.5 },
    { x: 10, y: 0 },
    { center: { x: 5, y: 0 }, radius: 0.5 },
    { x: -1, y: 0 },
);

if (!sweep) {
    throw new Error('Expected the relative-motion sweep to hit.');
}

console.log(
    `relative sweep toi=${sweep.toi.toFixed(3)}, normal=${sweep.normal.x},${sweep.normal.y}`,
);

function printCommitted(events: readonly { readonly type: string }[]): void {
    for (const transition of events) {
        console.log(`contact ${transition.type}`);
    }
}
