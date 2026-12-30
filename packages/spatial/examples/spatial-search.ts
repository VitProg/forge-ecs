import { F32, createWorld, numericComponent, tag } from '@forge-ecs/core';
import { createSpatialIndex } from '@forge-ecs/spatial';

const Position = numericComponent({
    x: F32,
    y: F32,
});
const Hostile = tag({ name: 'Hostile' });
const Pickup = tag({ name: 'Pickup' });

const ecs = createWorld();

ecs.types
    .component(Position)
    .tag(Hostile)
    .tag(Pickup);

const spatial = createSpatialIndex(ecs, {
    position: Position,
    readPosition(position) {
        return position;
    },
    cellSize: 8,
});

ecs.initialize();

const drone = ecs
    .newEntity()
    .set(Position, { x: 4, y: 3 })
    .setTag(Hostile);
const crate = ecs
    .newEntity()
    .set(Position, { x: 11, y: 2 })
    .setTag(Pickup);

spatial.updateMany([drone, crate]);

const nearbyHostile = spatial.queryRadius({ x: 0, y: 0 }, 6, {
    allTags: [Hostile],
});
const nearestPickup = spatial.nearest({ x: 0, y: 0 }, 20, {
    allTags: [Pickup],
});
const reusableNearby: typeof nearbyHostile = [];

spatial.queryRadiusInto({ x: 0, y: 0 }, 6, reusableNearby, { allTags: [Hostile] });

if (
    nearbyHostile.length !== 1 ||
    nearbyHostile[0] !== drone ||
    reusableNearby[0] !== drone
) {
    throw new Error('Spatial radius query did not return the nearby hostile.');
}

if (nearestPickup !== crate) {
    throw new Error('Spatial nearest query did not return the pickup.');
}

drone.ref(Position).x = 30;
spatial.update(drone);

if (spatial.anyInRadius({ x: 0, y: 0 }, 6, { allTags: [Hostile] })) {
    throw new Error('Spatial update did not move the hostile entry.');
}

spatial.remove(crate);
spatial.dispose();
ecs.dispose();

console.info('Spatial numeric search example passed.');
