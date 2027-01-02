import { F32, component, multiComponent, numericComponent } from '@forge-ecs/core';

/** Local collider point in the shared XY plane. */
export interface PhysicsPoint2 {
    readonly x: number;
    readonly y: number;
}

/** Supported rigid body modes mirrored by Rapier's 2D body descriptions. */
export type PhysicsBodyType = 'dynamic' | 'fixed' | 'kinematicPosition' | 'kinematicVelocity';

/** Per-body Rapier configuration. Position and velocity live in movement components. */
export interface PhysicsBodyConfig {
    type: PhysicsBodyType;
    gravityScale: number;
    linearDamping: number;
    angularDamping: number;
    canSleep: boolean;
    ccdEnabled: boolean;
}

/** Defaults applied by the body descriptor and its config helper. */
export const DEFAULT_PHYSICS_BODY_CONFIG: Readonly<PhysicsBodyConfig> = Object.freeze({
    type: 'dynamic',
    gravityScale: 1,
    linearDamping: 0,
    angularDamping: 0,
    canSleep: true,
    ccdEnabled: false,
});

/** Creates an independent body config with validated values checked by the feature at sync time. */
export function createPhysicsBodyConfig(overrides: Partial<PhysicsBodyConfig> = {}): PhysicsBodyConfig {
    return { ...DEFAULT_PHYSICS_BODY_CONFIG, ...overrides };
}

/** Marks an entity whose movement is owned by the Rapier feature. */
export const PhysicsBody = component<PhysicsBodyConfig>(
    () => createPhysicsBodyConfig(),
    {
        name: 'rapier2d.body-config',
        stableId: '@forge-ecs/rapier2d/body@1',
        codec: {
            write: (value) => ({ ...value }),
            read: (raw) => {
                if (!isRecord(raw) || !isPhysicsBodyType(raw.type) ||
                    typeof raw.gravityScale !== 'number' || !Number.isFinite(raw.gravityScale) ||
                    typeof raw.linearDamping !== 'number' || !Number.isFinite(raw.linearDamping) || raw.linearDamping < 0 ||
                    typeof raw.angularDamping !== 'number' || !Number.isFinite(raw.angularDamping) || raw.angularDamping < 0 ||
                    typeof raw.canSleep !== 'boolean' || typeof raw.ccdEnabled !== 'boolean') {
                    throw new TypeError('Physics body snapshot is invalid');
                }
                return {
                    type: raw.type,
                    gravityScale: raw.gravityScale,
                    linearDamping: raw.linearDamping,
                    angularDamping: raw.angularDamping,
                    canSleep: raw.canSleep,
                    ccdEnabled: raw.ccdEnabled,
                };
            },
        },
    },
);

/** Circle, cuboid, or local convex polygon used by a single Rapier collider. */
export type PhysicsColliderShape =
    | { readonly type: 'ball'; readonly radius: number }
    | { readonly type: 'cuboid'; readonly halfWidth: number; readonly halfHeight: number }
    | { readonly type: 'convexHull'; readonly vertices: readonly PhysicsPoint2[] };

/** One local collider attached to an entity's single rigid body. */
export interface PhysicsColliderConfig {
    shape: PhysicsColliderShape;
    translation: PhysicsPoint2;
    rotation: number;
    density: number;
    friction: number;
    restitution: number;
    sensor: boolean;
    enabled: boolean;
}

/** Repeatable collider descriptions allow compound shapes on one body. */
export const PhysicsCollider = multiComponent<PhysicsColliderConfig>(
    () => ({
        shape: { type: 'ball', radius: 0.5 },
        translation: { x: 0, y: 0 },
        rotation: 0,
        density: 1,
        friction: 0.5,
        restitution: 0,
        sensor: false,
        enabled: true,
    }),
    {
        name: 'rapier2d.collider-config',
        stableId: '@forge-ecs/rapier2d/collider@1',
        clone: clonePhysicsCollider,
        codec: {
            write: (value) => JSON.stringify(value),
            read: (raw) => {
                if (typeof raw !== 'string') throw new TypeError('Physics collider snapshot must be JSON text');
                const parsed: unknown = JSON.parse(raw);
                if (!isPhysicsColliderConfig(parsed)) throw new TypeError('Physics collider snapshot is invalid');
                return clonePhysicsCollider(parsed);
            },
        },
    },
);

/** Angular velocity synchronized with the shared pose components. */
export const AngularVelocity = numericComponent(
    { radiansPerSecond: F32 },
    { name: 'rapier2d.angular-velocity', stableId: '@forge-ecs/rapier2d/angular-velocity@1' },
);

function clonePhysicsCollider(value: PhysicsColliderConfig): PhysicsColliderConfig {
    const shape = value.shape.type === 'convexHull'
        ? { type: 'convexHull' as const, vertices: value.shape.vertices.map((point) => ({ x: point.x, y: point.y })) }
        : { ...value.shape };
    return {
        ...value,
        shape,
        translation: { x: value.translation.x, y: value.translation.y },
    };
}

function isPhysicsBodyType(value: unknown): value is PhysicsBodyType {
    return value === 'dynamic' || value === 'fixed' || value === 'kinematicPosition' || value === 'kinematicVelocity';
}

function isPhysicsColliderConfig(value: unknown): value is PhysicsColliderConfig {
    if (!isRecord(value) || !isRecord(value.shape) || !isRecord(value.translation) ||
        typeof value.translation.x !== 'number' || !Number.isFinite(value.translation.x) ||
        typeof value.translation.y !== 'number' || !Number.isFinite(value.translation.y) ||
        typeof value.rotation !== 'number' || !Number.isFinite(value.rotation) ||
        typeof value.density !== 'number' || !Number.isFinite(value.density) || value.density < 0 ||
        typeof value.friction !== 'number' || !Number.isFinite(value.friction) || value.friction < 0 ||
        typeof value.restitution !== 'number' || !Number.isFinite(value.restitution) ||
        value.restitution < 0 || value.restitution > 1 || typeof value.sensor !== 'boolean' ||
        typeof value.enabled !== 'boolean') return false;
    const shape = value.shape;
    if (shape.type === 'ball') return typeof shape.radius === 'number' && Number.isFinite(shape.radius) && shape.radius > 0;
    if (shape.type === 'cuboid') {
        return typeof shape.halfWidth === 'number' && Number.isFinite(shape.halfWidth) && shape.halfWidth > 0 &&
            typeof shape.halfHeight === 'number' && Number.isFinite(shape.halfHeight) && shape.halfHeight > 0;
    }
    if (shape.type === 'convexHull') {
        return Array.isArray(shape.vertices) && shape.vertices.length >= 3 && shape.vertices.every((point) =>
            isRecord(point) && typeof point.x === 'number' && Number.isFinite(point.x) &&
            typeof point.y === 'number' && Number.isFinite(point.y));
    }
    return false;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}
