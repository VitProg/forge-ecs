import { all, createFeature, resource } from '@forge-ecs/core';
import type { Entity, EntityGID, FeatureDef, World } from '@forge-ecs/core';
import RAPIER from '@dimforge/rapier2d-compat';
import type { Collider, RigidBody, TempContactManifold } from '@dimforge/rapier2d-compat';
import { Position, PreviousPosition, PreviousRotation, Rotation, Velocity } from '@forge-ecs/movement';
import { AngularVelocity, PhysicsBody, PhysicsCollider } from './components.js';
import type { PhysicsBodyConfig, PhysicsColliderConfig, PhysicsColliderShape, PhysicsPoint2 } from './components.js';

/** Fixed-step gravity and system ordering for a Rapier feature instance. */
export interface Rapier2dFeatureOptions {
    readonly gravity?: PhysicsPoint2;
    readonly order?: number;
}

/** Options for a swept circle cast. Delta is displacement over one normalized tick. */
export interface RapierCircleCastOptions {
    readonly origin: PhysicsPoint2;
    readonly rotation: number;
    readonly delta: PhysicsPoint2;
    readonly radius: number;
    readonly maxToi: number;
    readonly acceptGid?: (gid: EntityGID) => boolean;
}

/** First collider hit by a circle cast, with point and normal in world coordinates. */
export interface RapierCircleCastHit {
    readonly ownerGid: EntityGID;
    readonly colliderHandle: number;
    readonly toi: number;
    readonly point: PhysicsPoint2;
    /** Outward from the hit collider toward the moving circle. */
    readonly normal: PhysicsPoint2;
}

/** Options for a stationary circle intersection query. */
export interface RapierCircleOverlapOptions {
    readonly center: PhysicsPoint2;
    readonly rotation: number;
    readonly radius: number;
    readonly acceptGid?: (gid: EntityGID) => boolean;
}

/** A collider-owner identity intersecting a circle; no contact geometry is implied. */
export interface RapierCircleOverlapHit {
    readonly ownerGid: EntityGID;
}

/** Contact geometry copied from one Rapier collider pair. Used by the optional Contacts adapter. */
export interface RapierContactSample {
    readonly a: EntityGID;
    readonly b: EntityGID;
    readonly geometry: {
        readonly normal: PhysicsPoint2;
        readonly point: PhysicsPoint2;
        readonly penetration: number;
    };
}

/** Complete manifold snapshot used as the input frame for the optional Contacts adapter. */
export interface RapierContactReadResult {
    readonly complete: boolean;
    readonly contacts: readonly RapierContactSample[];
    readonly diagnostic?: string;
}

interface BodyRecord {
    readonly gid: EntityGID;
    readonly body: RigidBody;
    colliders: Collider[];
    bodyFingerprint: string;
    colliderFingerprint: string;
    readonly bodyType: PhysicsBodyConfig['type'];
}

interface RapierRuntime {
    readonly physicsWorld: RAPIER.World;
    readonly bodies: Map<string, BodyRecord>;
    readonly colliderOwners: Map<number, EntityGID>;
    disposed: boolean;
    dispose(): void;
}

/** Per-world Rapier state. It is derived runtime data and is never serialized by Core. */
const RapierRuntimeResource = resource<RapierRuntime>({
    name: 'rapier2d.runtime',
    onDelete: (runtime) => runtime.dispose(),
});

let initialization: Promise<void> | undefined;

/** Initializes the embedded Rapier WASM before creating the feature definition. */
export async function createRapier2dFeature(options: Rapier2dFeatureOptions = {}): Promise<FeatureDef> {
    const gravity = options.gravity ?? { x: 0, y: -9.81 };
    const order = options.order ?? 0;
    if (!Number.isFinite(gravity.x) || !Number.isFinite(gravity.y)) {
        throw new RangeError('Rapier gravity must have finite components');
    }
    if (!Number.isFinite(order)) throw new RangeError('Rapier fixed order must be finite');
    initialization ??= RAPIER.init();
    await initialization;
    const worldGravity = Object.freeze({ x: gravity.x, y: gravity.y });

    return createFeature({
        registerTypes(world: World): void {
            world.types
                .component(Position)
                .component(PreviousPosition)
                .component(Rotation)
                .component(PreviousRotation)
                .component(Velocity)
                .component(AngularVelocity)
                .component(PhysicsBody)
                .multi(PhysicsCollider)
                .resource(RapierRuntimeResource);
        },
        registerServices(world: World): void {
            const physicsWorld = new RAPIER.World(worldGravity);
            const runtime = createRuntime(physicsWorld);
            world.setResource(RapierRuntimeResource, runtime);
        },
        registerSystems(world: World): void {
            world.systems.addFixed((dtSeconds, currentWorld) => {
                stepRapierWorld(currentWorld, dtSeconds);
            }, order, { name: 'Rapier 2D fixed step and pose sync' });
        },
    });
}

/** Returns the Rapier rigid body owned by an entity, if its config is registered. */
export function getRapierBody(world: World, gid: EntityGID): RigidBody | undefined {
    if (!world.resolve(gid)) return undefined;
    const runtime = world.tryGetResource(RapierRuntimeResource);
    return runtime?.bodies.get(gidKey(gid))?.body;
}

/** Returns the Rapier collider handles attached to one ECS rigid body. */
export function getRapierColliders(world: World, gid: EntityGID): readonly number[] {
    if (!world.resolve(gid)) return [];
    const runtime = world.tryGetResource(RapierRuntimeResource);
    return runtime?.bodies.get(gidKey(gid))?.colliders.map((collider) => collider.handle) ?? [];
}

/** Resolves a live Rapier collider handle back to its ECS entity identity. */
export function getRapierColliderOwner(world: World, colliderHandle: number): EntityGID | undefined {
    const gid = world.tryGetResource(RapierRuntimeResource)?.colliderOwners.get(colliderHandle);
    return gid && world.resolve(gid) ? gid : undefined;
}

/** Casts a circle through the latest Rapier query state and returns its first accepted collider. */
export function castRapierCircle(
    world: World,
    options: RapierCircleCastOptions,
): RapierCircleCastHit | undefined {
    validateCircleCastOptions(options);
    const runtime = world.tryGetResource(RapierRuntimeResource);

    if (!runtime || runtime.disposed) return undefined;

    const hit = runtime.physicsWorld.castShape(
        { x: options.origin.x, y: options.origin.y },
        options.rotation,
        { x: options.delta.x, y: options.delta.y },
        new RAPIER.Ball(options.radius),
        0,
        options.maxToi,
        true,
        undefined,
        undefined,
        undefined,
        undefined,
        (collider) => {
            const owner = runtime.colliderOwners.get(collider.handle);

            if (!owner || !world.resolve(owner)) return false;

            return options.acceptGid?.(copyGid(owner)) ?? true;
        },
    );

    if (!hit) return undefined;

    const owner = runtime.colliderOwners.get(hit.collider.handle);

    if (!owner || !world.resolve(owner)) return undefined;

    return Object.freeze({
        ownerGid: copyGid(owner),
        colliderHandle: hit.collider.handle,
        toi: hit.time_of_impact,
        point: Object.freeze({ x: hit.witness1.x, y: hit.witness1.y }),
        normal: Object.freeze({ x: hit.normal1.x, y: hit.normal1.y }),
    });
}

/** Returns unique ECS owners whose current colliders intersect a stationary circle. */
export function overlapRapierCircle(
    world: World,
    options: RapierCircleOverlapOptions,
): readonly RapierCircleOverlapHit[] {
    validateCircleOverlapOptions(options);
    const runtime = world.tryGetResource(RapierRuntimeResource);

    if (!runtime || runtime.disposed) return Object.freeze([]);

    const owners = new Map<string, EntityGID>();
    const shape = new RAPIER.Ball(options.radius);

    runtime.physicsWorld.intersectionsWithShape(
        { x: options.center.x, y: options.center.y },
        options.rotation,
        shape,
        (collider) => {
            const owner = runtime.colliderOwners.get(collider.handle);

            if (owner && world.resolve(owner)) owners.set(gidKey(owner), owner);

            return true;
        },
        undefined,
        undefined,
        undefined,
        undefined,
        (collider) => {
            const owner = runtime.colliderOwners.get(collider.handle);

            return owner !== undefined && world.resolve(owner) !== undefined &&
                (options.acceptGid?.(copyGid(owner)) ?? true);
        },
    );

    return Object.freeze(
        [...owners.values()]
            .sort(compareEntityGid)
            .map((ownerGid) => Object.freeze({ ownerGid: copyGid(ownerGid) })),
    );
}

/** Reads the current solid Rapier contact manifolds and deduplicates collider pairs by ECS body pair. */
export function readRapierContactSamples(world: World): RapierContactReadResult {
    const runtime = world.tryGetResource(RapierRuntimeResource);

    if (!runtime) {
        return Object.freeze({
            complete: true,
            contacts: Object.freeze([]),
        });
    }

    if (runtime.disposed) {
        return Object.freeze({
            complete: false,
            contacts: Object.freeze([]),
            diagnostic: 'Rapier2dFeature is not active in this World.',
        });
    }

    const colliders = runtime.bodies.values();
    const colliderList: Collider[] = [];

    for (const body of colliders) {
        colliderList.push(...body.colliders);
    }

    const byEntityPair = new Map<string, RapierContactSample>();
    let incompleteManifold = false;

    for (const collider1 of colliderList) {
        const owner1 = runtime.colliderOwners.get(collider1.handle);

        if (!owner1 || !world.resolve(owner1)) continue;

        runtime.physicsWorld.contactPairsWith(collider1, (collider2) => {
            if (collider1.handle >= collider2.handle) return;

            const owner2 = runtime.colliderOwners.get(collider2.handle);

            if (!owner2 || !world.resolve(owner2) || sameEntityGid(owner1, owner2)) return;

            runtime.physicsWorld.contactPair(collider1, collider2, (manifold, flipped) => {
                if (manifold.numSolverContacts() === 0 && manifold.numContacts() === 0) return;

                const geometry = readManifoldGeometry(manifold, flipped, collider1, collider2);

                if (!geometry) {
                    incompleteManifold = true;

                    return;
                }

                const reversed = compareEntityGid(owner1, owner2) > 0;
                const a = reversed ? owner2 : owner1;
                const b = reversed ? owner1 : owner2;
                const sample: RapierContactSample = Object.freeze({
                    a: copyGid(a),
                    b: copyGid(b),
                    geometry: Object.freeze({
                        normal: Object.freeze({
                            x: reversed ? -geometry.normal.x : geometry.normal.x,
                            y: reversed ? -geometry.normal.y : geometry.normal.y,
                        }),
                        point: Object.freeze({ x: geometry.point.x, y: geometry.point.y }),
                        penetration: geometry.penetration,
                    }),
                });
                const key = entityPairKey(a, b);
                const previous = byEntityPair.get(key);

                if (!previous || sample.geometry.penetration > previous.geometry.penetration) {
                    byEntityPair.set(key, sample);
                }
            });
        });
    }

    return Object.freeze({
        complete: !incompleteManifold,
        contacts: Object.freeze(
            [...byEntityPair.values()].sort((left, right) => entityPairKey(left.a, left.b).localeCompare(entityPairKey(right.a, right.b))),
        ),
        ...(incompleteManifold
            ? { diagnostic: 'A Rapier contact manifold did not expose a finite point and normal.' }
            : {}),
    });
}

function createRuntime(physicsWorld: RAPIER.World): RapierRuntime {
    const runtime: RapierRuntime = {
        physicsWorld,
        bodies: new Map(),
        colliderOwners: new Map(),
        disposed: false,
        dispose(): void {
            if (runtime.disposed) return;
            runtime.disposed = true;
            runtime.bodies.clear();
            runtime.colliderOwners.clear();
            runtime.physicsWorld.free();
        },
    };
    return runtime;
}

function stepRapierWorld(world: World, dtSeconds: number): void {
    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
        throw new RangeError('Rapier fixed step must be positive and finite');
    }
    const runtime = world.getResource(RapierRuntimeResource);
    if (runtime.disposed) throw new Error('Rapier feature is disposed');
    const desired = new Map<string, Entity>();
    world.query(all(PhysicsBody)).forEach((entity) => {
        desired.set(gidKey(entity.gid), entity);
    });
    for (const [key, record] of runtime.bodies) {
        if (!desired.has(key)) removeBody(runtime, key, record);
    }

    for (const [key, entity] of desired) {
        requireTransforms(entity);
        const bodyConfig = validateBodyConfig(entity.ref(PhysicsBody));
        const colliderConfigs = readColliderConfigs(world, entity);
        const bodyFingerprint = JSON.stringify(bodyConfig);
        const colliderFingerprint = JSON.stringify(colliderConfigs);
        let record = runtime.bodies.get(key);
        if (record && record.bodyFingerprint !== bodyFingerprint) {
            removeBody(runtime, key, record);
            record = undefined;
        }
        if (!record) {
            record = createBody(runtime, entity, bodyConfig, colliderConfigs, bodyFingerprint, colliderFingerprint);
            runtime.bodies.set(key, record);
        } else if (record.colliderFingerprint !== colliderFingerprint) {
            removeColliders(runtime, record);
            attachColliders(runtime, entity, record, colliderConfigs);
            record.colliderFingerprint = colliderFingerprint;
        }
    }

    runtime.physicsWorld.timestep = dtSeconds;
    for (const [key, entity] of desired) {
        const record = runtime.bodies.get(key);
        if (!record) continue;
        copyPoseToPrevious(entity);
        syncEntityToBody(entity, record);
    }
    runtime.physicsWorld.step();
    for (const [key, entity] of desired) {
        const record = runtime.bodies.get(key);
        if (record) syncBodyToEntity(entity, record);
    }
}

function createBody(
    runtime: RapierRuntime,
    entity: Entity,
    config: PhysicsBodyConfig,
    colliders: readonly PhysicsColliderConfig[],
    bodyFingerprint: string,
    colliderFingerprint: string,
): BodyRecord {
    const position = entity.ref(Position);
    const rotation = entity.ref(Rotation);
    const velocity = entity.ref(Velocity);
    const angularVelocity = entity.has(AngularVelocity) ? entity.ref(AngularVelocity).radiansPerSecond : 0;
    const description = bodyDescription(config)
        .setTranslation(position.x, position.y)
        .setRotation(rotation.angle)
        .setLinvel(velocity.x, velocity.y)
        .setAngvel(angularVelocity)
        .setGravityScale(config.gravityScale)
        .setLinearDamping(config.linearDamping)
        .setAngularDamping(config.angularDamping)
        .setCanSleep(config.canSleep)
        .setCcdEnabled(config.ccdEnabled);
    const body = runtime.physicsWorld.createRigidBody(description);
    const record: BodyRecord = {
        gid: entity.gid,
        body,
        colliders: [],
        bodyFingerprint,
        colliderFingerprint,
        bodyType: config.type,
    };
    try {
        attachColliders(runtime, entity, record, colliders);
    } catch (error) {
        runtime.physicsWorld.removeRigidBody(body);
        throw error;
    }
    return record;
}

function bodyDescription(config: PhysicsBodyConfig): RAPIER.RigidBodyDesc {
    switch (config.type) {
        case 'dynamic': return RAPIER.RigidBodyDesc.dynamic();
        case 'fixed': return RAPIER.RigidBodyDesc.fixed();
        case 'kinematicPosition': return RAPIER.RigidBodyDesc.kinematicPositionBased();
        case 'kinematicVelocity': return RAPIER.RigidBodyDesc.kinematicVelocityBased();
    }
}

function attachColliders(
    runtime: RapierRuntime,
    entity: Entity,
    record: BodyRecord,
    colliders: readonly PhysicsColliderConfig[],
): void {
    const start = record.colliders.length;
    try {
        for (const config of colliders) {
            const description = colliderDescription(config);
            const collider = runtime.physicsWorld.createCollider(description, record.body);
            record.colliders.push(collider);
            runtime.colliderOwners.set(collider.handle, entity.gid);
        }
    } catch (error) {
        while (record.colliders.length > start) {
            const collider = record.colliders.pop();
            if (!collider) continue;
            runtime.colliderOwners.delete(collider.handle);
            runtime.physicsWorld.removeCollider(collider, true);
        }
        throw error;
    }
}

function colliderDescription(config: PhysicsColliderConfig): RAPIER.ColliderDesc {
    const shape = config.shape;
    let description: RAPIER.ColliderDesc;
    switch (shape.type) {
        case 'ball':
            description = RAPIER.ColliderDesc.ball(shape.radius);
            break;
        case 'cuboid':
            description = RAPIER.ColliderDesc.cuboid(shape.halfWidth, shape.halfHeight);
            break;
        case 'convexHull': {
            const vertices = new Float32Array(shape.vertices.flatMap((point) => [point.x, point.y]));
            const convex = RAPIER.ColliderDesc.convexHull(vertices);
            if (!convex) throw new RangeError('Rapier could not construct a convex hull from collider vertices');
            description = convex;
            break;
        }
    }
    return description
        .setTranslation(config.translation.x, config.translation.y)
        .setRotation(config.rotation)
        .setDensity(config.density)
        .setFriction(config.friction)
        .setRestitution(config.restitution)
        .setSensor(config.sensor)
        .setEnabled(config.enabled);
}

function syncEntityToBody(entity: Entity, record: BodyRecord): void {
    const position = entity.ref(Position);
    const rotation = entity.ref(Rotation);
    const velocity = entity.ref(Velocity);
    const angularVelocity = entity.has(AngularVelocity) ? entity.ref(AngularVelocity).radiansPerSecond : 0;
    switch (record.bodyType) {
        case 'dynamic':
            break;
        case 'fixed':
            record.body.setTranslation({ x: position.x, y: position.y }, true);
            record.body.setRotation(rotation.angle, true);
            break;
        case 'kinematicPosition':
            record.body.setNextKinematicTranslation({ x: position.x, y: position.y });
            record.body.setNextKinematicRotation(rotation.angle);
            break;
        case 'kinematicVelocity':
            record.body.setLinvel({ x: velocity.x, y: velocity.y }, true);
            record.body.setAngvel(angularVelocity, true);
            break;
    }
}

function syncBodyToEntity(entity: Entity, record: BodyRecord): void {
    const position = entity.ref(Position);
    const rotation = entity.ref(Rotation);
    const velocity = entity.ref(Velocity);
    const translation = record.body.translation();
    const linearVelocity = record.body.linvel();
    position.x = translation.x;
    position.y = translation.y;
    rotation.angle = record.body.rotation();
    velocity.x = linearVelocity.x;
    velocity.y = linearVelocity.y;
    if (entity.has(AngularVelocity)) entity.ref(AngularVelocity).radiansPerSecond = record.body.angvel();
}

function copyPoseToPrevious(entity: Entity): void {
    if (entity.has(PreviousPosition)) {
        const current = entity.ref(Position);
        const previous = entity.ref(PreviousPosition);
        previous.x = current.x;
        previous.y = current.y;
    }
    if (entity.has(PreviousRotation)) entity.ref(PreviousRotation).angle = entity.ref(Rotation).angle;
}

function readColliderConfigs(world: World, entity: Entity): PhysicsColliderConfig[] {
    if (!entity.has(PhysicsCollider)) return [];
    const colliders = world.multi(entity, PhysicsCollider);
    const result: PhysicsColliderConfig[] = [];
    for (let index = 0; index < colliders.length; index++) {
        result.push(validateColliderConfig(colliders.get(index)));
    }
    return result;
}

function validateBodyConfig(config: PhysicsBodyConfig): PhysicsBodyConfig {
    if (!['dynamic', 'fixed', 'kinematicPosition', 'kinematicVelocity'].includes(config.type) ||
        !Number.isFinite(config.gravityScale) || !Number.isFinite(config.linearDamping) || config.linearDamping < 0 ||
        !Number.isFinite(config.angularDamping) || config.angularDamping < 0 ||
        typeof config.canSleep !== 'boolean' || typeof config.ccdEnabled !== 'boolean') {
        throw new RangeError('Physics body config is invalid');
    }
    return { ...config };
}

function validateCircleCastOptions(options: RapierCircleCastOptions): void {
    if (!options || typeof options !== 'object') {
        throw new TypeError('Circle cast options are required');
    }
    if (!isFinitePoint(options.origin) || !isFinitePoint(options.delta) ||
        !Number.isFinite(options.rotation) || !Number.isFinite(options.radius) || options.radius <= 0 ||
        !Number.isFinite(options.maxToi) || options.maxToi <= 0 || options.maxToi > 1 ||
        (options.acceptGid !== undefined && typeof options.acceptGid !== 'function')) {
        throw new RangeError('Circle cast options are invalid');
    }
}

function validateCircleOverlapOptions(options: RapierCircleOverlapOptions): void {
    if (!options || typeof options !== 'object') {
        throw new TypeError('Circle overlap options are required');
    }
    if (!isFinitePoint(options.center) || !Number.isFinite(options.rotation) ||
        !Number.isFinite(options.radius) || options.radius <= 0 ||
        (options.acceptGid !== undefined && typeof options.acceptGid !== 'function')) {
        throw new RangeError('Circle overlap options are invalid');
    }
}

function readManifoldGeometry(
    manifold: TempContactManifold,
    flipped: boolean,
    collider1: Collider,
    collider2: Collider,
): RapierContactSample['geometry'] | undefined {
    const rawNormal = manifold.normal();
    const normal = flipped
        ? { x: -rawNormal.x, y: -rawNormal.y }
        : { x: rawNormal.x, y: rawNormal.y };

    if (!isFinitePoint(normal) || Math.hypot(normal.x, normal.y) < Number.EPSILON) {
        return undefined;
    }

    let bestPoint: PhysicsPoint2 | undefined;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (let index = 0; index < manifold.numSolverContacts(); index++) {
        const point = manifold.solverContactPoint(index);
        const distance = manifold.solverContactDist(index);

        if (point && isFinitePoint(point) && Number.isFinite(distance) && distance < bestDistance) {
            bestPoint = { x: point.x, y: point.y };
            bestDistance = distance;
        }
    }

    if (!bestPoint) {
        const collider = flipped ? collider2 : collider1;

        for (let index = 0; index < manifold.numContacts(); index++) {
            const localPoint = manifold.localContactPoint1(index);
            const distance = manifold.contactDist(index);

            if (!localPoint || !isFinitePoint(localPoint) || !Number.isFinite(distance) || distance >= bestDistance) {
                continue;
            }

            bestPoint = colliderLocalPointToWorld(collider, localPoint);
            bestDistance = distance;
        }
    }

    if (!bestPoint) return undefined;

    return Object.freeze({
        normal: Object.freeze(normal),
        point: Object.freeze(bestPoint),
        penetration: Math.max(0, -bestDistance),
    });
}

function colliderLocalPointToWorld(collider: Collider, point: PhysicsPoint2): PhysicsPoint2 {
    const position = collider.translation();
    const rotation = collider.rotation();
    const cosine = Math.cos(rotation);
    const sine = Math.sin(rotation);

    return {
        x: position.x + point.x * cosine - point.y * sine,
        y: position.y + point.x * sine + point.y * cosine,
    };
}

function validateColliderConfig(config: PhysicsColliderConfig): PhysicsColliderConfig {
    const shape = config.shape;
    if (!shape || typeof shape !== 'object') throw new TypeError('Collider shape is required');
    switch (shape.type) {
        case 'ball':
            if (!Number.isFinite(shape.radius) || shape.radius <= 0) throw new RangeError('Collider radius must be positive');
            break;
        case 'cuboid':
            if (!Number.isFinite(shape.halfWidth) || shape.halfWidth <= 0 ||
                !Number.isFinite(shape.halfHeight) || shape.halfHeight <= 0) {
                throw new RangeError('Collider half extents must be positive');
            }
            break;
        case 'convexHull':
            if (shape.vertices.length < 3 || shape.vertices.some((point) => !isFinitePoint(point))) {
                throw new RangeError('Convex hull must have at least three finite local points');
            }
            break;
        default:
            throw new TypeError('Collider shape type is unsupported');
    }
    if (!isFinitePoint(config.translation) || !Number.isFinite(config.rotation) ||
        !Number.isFinite(config.density) || config.density < 0 ||
        !Number.isFinite(config.friction) || config.friction < 0 ||
        !Number.isFinite(config.restitution) || config.restitution < 0 || config.restitution > 1 ||
        typeof config.sensor !== 'boolean' || typeof config.enabled !== 'boolean') {
        throw new RangeError('Collider properties are invalid');
    }
    return config;
}

function isFinitePoint(point: PhysicsPoint2): boolean {
    return Number.isFinite(point.x) && Number.isFinite(point.y);
}

function requireTransforms(entity: Entity): void {
    if (!entity.has(Position) || !entity.has(Rotation) || !entity.has(Velocity)) {
        throw new Error('Entities with PhysicsBody require movement Position, Rotation, and Velocity components');
    }
}

function removeColliders(runtime: RapierRuntime, record: BodyRecord): void {
    for (const collider of record.colliders) {
        runtime.colliderOwners.delete(collider.handle);
        runtime.physicsWorld.removeCollider(collider, true);
    }
    record.colliders.length = 0;
}

function removeBody(runtime: RapierRuntime, key: string, record: BodyRecord): void {
    for (const collider of record.colliders) runtime.colliderOwners.delete(collider.handle);
    runtime.physicsWorld.removeRigidBody(record.body);
    runtime.bodies.delete(key);
}

function gidKey(gid: EntityGID): string {
    return `${gid.epoch}:${gid.id}:${gid.generation}`;
}

function entityPairKey(a: EntityGID, b: EntityGID): string {
    const left = compareEntityGid(a, b) <= 0 ? a : b;
    const right = left === a ? b : a;

    return `${gidKey(left)}>${gidKey(right)}`;
}

function compareEntityGid(a: EntityGID, b: EntityGID): number {
    if (a.epoch !== b.epoch) return a.epoch - b.epoch;
    if (a.id !== b.id) return a.id - b.id;
    return a.generation - b.generation;
}

function sameEntityGid(a: EntityGID, b: EntityGID): boolean {
    return a.world === b.world && a.epoch === b.epoch && a.id === b.id && a.generation === b.generation;
}

function copyGid(gid: EntityGID): EntityGID {
    return Object.freeze({
        world: gid.world,
        epoch: gid.epoch,
        id: gid.id,
        generation: gid.generation,
    });
}
