# @forge-ecs/rapier2d

`@forge-ecs/rapier2d` is an optional ForgeECS fixed-step physics feature backed by the pinned `@dimforge/rapier2d-compat` 0.21.0 WASM package. ForgeECS owns ECS data and the application loop. Rapier owns rigid-body motion. This package has no PixiJS or game-specific dependency.

## Install and initialize

```sh
npm install @forge-ecs/rapier2d@0.1.0 @forge-ecs/core@^0.5.4 @forge-ecs/movement@0.1.0
# Only when using the optional manifold-to-Contacts adapter:
npm install @forge-ecs/contacts@0.1.0
```

Initialize the embedded WASM before initializing the Core world. Each call creates a feature definition. Each world that registers it owns one Rapier `World` resource.

```ts
import { createWorld } from '@forge-ecs/core';
import { createRapier2dFeature } from '@forge-ecs/rapier2d';

const world = createWorld();
world.addFeature(await createRapier2dFeature({ gravity: { x: 0, y: -9.81 }, order: 20 }));
world.initialize();
// Add entities, then advance with world.fixed(dtSeconds).
world.dispose(); // frees the owned Rapier World
```

`gravity` defaults to `(0, -9.81)` and `order` defaults to `0`. The feature rejects non-finite gravity/order and non-positive or non-finite fixed-step durations.

## Components and collider shapes

The public entry exports `PhysicsBody`, `PhysicsCollider`, `AngularVelocity`, `createPhysicsBodyConfig`, `DEFAULT_PHYSICS_BODY_CONFIG`, `createRapier2dFeature`, `getRapierBody`, `getRapierColliders`, `getRapierColliderOwner`, `castRapierCircle`, and `overlapRapierCircle` with their query option/result types.

An entity with `PhysicsBody` must also have `Position`, `Rotation`, and `Velocity` from `@forge-ecs/movement`. `PreviousPosition` and `PreviousRotation` are updated when present. `AngularVelocity` is optional and stores radians per second. Body modes are `dynamic`, `fixed`, `kinematicPosition`, and `kinematicVelocity`. `createPhysicsBodyConfig()` defaults to a dynamic body with gravity scale `1`, zero linear/angular damping, sleeping enabled, and CCD disabled. Its override fields are `type`, `gravityScale`, `linearDamping`, `angularDamping`, `canSleep`, and `ccdEnabled`.

An entity has one rigid body and may have zero or more `PhysicsCollider` multi records. Supported local shapes are `ball`, `cuboid`, and `convexHull`. Each record can set local translation/rotation, density, friction, restitution, sensor, and enabled state. The default collider is a radius-`0.5` ball at the origin with zero rotation, density `1`, friction `0.5`, zero restitution, sensor disabled, and enabled state. Convex hulls take at least three finite local points. Multiple convex pieces stay attached to the same body, which lets a geometry adapter represent a compound shape without this package owning polygon operations.

Dynamic bodies write pose and velocity back to movement components after each step. Fixed and position-kinematic bodies read pose from ECS. Velocity-kinematic bodies read velocity from ECS. The configured fixed-system `order` controls integration relative to other Core fixed systems.

## Lifecycle and handles

The feature creates body/collider handles when component data appears, updates colliders when their descriptions change, and removes handles when the body component or entity disappears. Core snapshots retain serializable ECS configuration. Rapier handles are derived runtime state, so after a Core load they are rebuilt on the next fixed step. Disposing the Core world clears runtime maps and frees its Rapier `World` once.

`getRapierBody(world, gid)` returns a live body or `undefined`. `getRapierColliders(world, gid)` returns collider handles for that entity. `getRapierColliderOwner(world, handle)` resolves a live collider handle to its ECS GID. These handles belong to one world and become invalid after removal, world load/rebuild, or disposal. Do not retain them across those lifecycle boundaries.

`castRapierCircle(world, options)` performs a first-hit query against the latest Rapier query state. `origin` and `rotation` define the circle's initial world pose, `delta` is displacement over one normalized tick, `radius` must be positive, and `maxToi` must be in `(0, 1]`. An optional `acceptGid` predicate filters whole ECS collider owners, including entities that have several collider records. The result contains the exact owner GID, hit collider handle, normalized TOI, world-space target witness point, and world-space outward normal from target toward the moving circle. Schedule a query after the Rapier fixed step whose collider state it should inspect. If the moving circle is submitted as ContactTracker endpoint A, negate this normal to meet the tracker's A-to-B normal convention.

`overlapRapierCircle(world, options)` performs a stationary intersection query and returns unique frozen owner GIDs. It provides no point, normal, or TOI. Use it for overlap gating or selection. The Contacts tracker requires actual contact geometry, so these query results cannot be submitted as `ContactsTransition` observations.

## Contact lifecycle adapter

The optional `@forge-ecs/rapier2d/contacts` subpath composes Rapier manifolds with the backend-neutral `@forge-ecs/contacts/ecs` tracker. Add the Rapier feature first, then register the Contacts feature at a greater fixed-system order:

```ts
import { createRapier2dFeature } from '@forge-ecs/rapier2d';
import { createRapierContactsFeature } from '@forge-ecs/rapier2d/contacts';
import { ContactsTransition } from '@forge-ecs/contacts/ecs';

world.addFeature(await createRapier2dFeature({ order: 10 }));
world.addFeature(createRapierContactsFeature({ order: 11 }));
world.systems.addEventReceiver(ContactsTransition, (transition) => {
    console.log(transition.type, transition.a, transition.b);
});
```

The adapter reads solid Rapier contact manifolds after the fixed step, deduplicates compound collider contacts to one unordered ECS body pair, and forwards actual world-space manifold point and normal. TOI is absent because Rapier contact-pair manifolds do not report the sweep time. Sensor intersections are not contacts for this adapter because they have no contact manifold normal. Deleted endpoints produce an explicit `destroyed` exit and removed body/collider state produces `removed`. Separation produces the tracker's ordinary exit. Core reset/load changes entity epoch and silently clears the prior tracker generation, with no synthetic reset exit.

When gameplay also collects synthetic sweeps, create one `createRapierContactsCollector()` and merge its complete `contacts` and `exclusions` into the same Contacts provider. Do not register a second Contacts feature in that World. The collector tracks only pairs it observed from Rapier, so it will not classify unrelated synthetic pairs as removed.

## Headless example and checks

From a ForgeECS checkout, run `pnpm --filter @forge-ecs/rapier2d example`. The packaged `dist/examples/headless-lifecycle.js` creates a body with two convex colliders, advances fixed steps, verifies pose synchronization, destroys the entity, and disposes the world. The package's `test` script runs TypeScript build and lifecycle tests. `prepack` builds the package output.

## Scope and licenses

The root feature provides body/collider lifecycle and transform synchronization. The optional `@forge-ecs/rapier2d/contacts` subpath collects actual Rapier manifold transitions through `@forge-ecs/contacts`. The package does not decompose polygons, build meshes, apply damage, or choose gameplay policy. The package source is MIT licensed. The pinned Rapier dependency is Apache-2.0. See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) and the included `LICENSES/Apache-2.0.txt` for dependency attribution and the full license text.
