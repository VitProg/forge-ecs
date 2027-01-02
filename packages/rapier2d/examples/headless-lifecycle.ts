import { createWorld } from '@forge-ecs/core';
import {
    AngularVelocity,
    PhysicsBody,
    PhysicsCollider,
    createPhysicsBodyConfig,
    createRapier2dFeature,
    getRapierBody,
    getRapierColliders,
} from '../src/index.js';
import { Position, PreviousPosition, PreviousRotation, Rotation, Velocity } from '@forge-ecs/movement';

const world = createWorld();
world.addFeature(await createRapier2dFeature({ gravity: { x: 0, y: 0 } }));
world.initialize();

const ship = world.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(PreviousPosition, { x: 0, y: 0 })
    .set(Rotation, { angle: 0 })
    .set(PreviousRotation, { angle: 0 })
    .set(Velocity, { x: 2, y: 0 })
    .set(AngularVelocity, { radiansPerSecond: 0 })
    .set(PhysicsBody, createPhysicsBodyConfig({ gravityScale: 0 }));

const colliders = world.multi(ship, PhysicsCollider);
colliders.add({
    shape: { type: 'convexHull', vertices: [{ x: -0.5, y: -0.3 }, { x: 0.6, y: 0 }, { x: -0.5, y: 0.3 }] },
    translation: { x: -0.3, y: 0 },
    rotation: 0,
    density: 1,
    friction: 0.5,
    restitution: 0,
    sensor: false,
    enabled: true,
});
colliders.add({
    shape: { type: 'convexHull', vertices: [{ x: -0.4, y: -0.25 }, { x: 0.5, y: 0 }, { x: -0.4, y: 0.25 }] },
    translation: { x: 0.35, y: 0 },
    rotation: 0,
    density: 1,
    friction: 0.5,
    restitution: 0,
    sensor: false,
    enabled: true,
});

for (let index = 0; index < 60; index++) world.fixed(1 / 60);
if (!getRapierBody(world, ship.gid) || getRapierColliders(world, ship.gid).length !== 2) {
    throw new Error('Compound Rapier body lifecycle failed');
}
if (ship.ref(Position).x <= 0) throw new Error('Rapier pose was not synchronized back to ECS');

ship.destroy();
world.fixed(1 / 60);
if (getRapierBody(world, ship.gid)) throw new Error('Destroyed ECS entity retained a Rapier body');
world.dispose();
console.log('rapier2d: compound body, fixed step, transform sync, cleanup, and dispose');
