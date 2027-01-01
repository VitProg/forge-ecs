import { all, component, createFeature, event, tag } from '@forge-ecs/core';
import type { Codec, Entity, FeatureDef, SystemFunction, World } from '@forge-ecs/core';
import { FreeMovementTag, Position, Rotation } from '@forge-ecs/movement';

/** A point in the XY plane. */
export interface Point2D {
    readonly x: number;
    readonly y: number;
}

/** A straight path section from start to end. */
export interface LinePathSection {
    readonly kind: 'line';
    readonly start: Point2D;
    readonly end: Point2D;
}

/** A circular arc whose angles and sweep are measured in radians. */
export interface ArcPathSection {
    readonly kind: 'arc';
    readonly center: Point2D;
    readonly radius: number;
    readonly startAngle: number;
    readonly sweepAngle: number;
}

/** A path section accepted by preparePath. */
export type PathSection = LinePathSection | ArcPathSection;

/** A prepared straight section with immutable distance metadata. */
export interface PreparedLineSection extends LinePathSection {
    readonly length: number;
    readonly cumulativeStart: number;
    readonly deltaX: number;
    readonly deltaY: number;
}

/** A prepared circular section with immutable distance metadata. */
export interface PreparedArcSection extends ArcPathSection {
    readonly length: number;
    readonly cumulativeStart: number;
}

/** A validated path snapshot that can be shared by any number of entities. */
export interface PreparedPath {
    readonly [preparedPathBrand]: true;
    readonly sections: readonly (PreparedLineSection | PreparedArcSection)[];
    readonly length: number;
}

/** Position and unit tangent at one distance along a prepared path. */
export interface PathSample {
    readonly position: Point2D;
    readonly tangent: Point2D;
    readonly distance: number;
    readonly sectionIndex: number;
}

const CONTINUITY_ABSOLUTE_TOLERANCE = 1e-9;
const preparedPathBrand: unique symbol = Symbol('path-following.prepared-path');

/** Copies, validates, measures, and freezes path geometry for repeated sampling. */
export function preparePath(sections: readonly PathSection[]): PreparedPath {
    if (!Array.isArray(sections)) {
        throw new TypeError('Path sections must be an array.');
    }

    const prepared: Array<PreparedLineSection | PreparedArcSection> = [];
    let totalLength = 0;
    let previousEnd: Point2D | undefined;

    for (const [index, section] of sections.entries()) {
        if (section.kind === 'line') {
            const start = copyPoint(section.start, `sections[${index}].start`);
            const end = copyPoint(section.end, `sections[${index}].end`);

            assertContinuous(previousEnd, start, index);
            const deltaX = end.x - start.x;
            const deltaY = end.y - start.y;
            const length = Math.hypot(deltaX, deltaY);

            if (
                !Number.isFinite(deltaX) ||
                !Number.isFinite(deltaY) ||
                !Number.isFinite(length)
            ) {
                throw new RangeError(`sections[${index}] has a non-finite length.`);
            }

            prepared.push(
                Object.freeze({
                    kind: 'line',
                    start,
                    end,
                    length,
                    cumulativeStart: totalLength,
                    deltaX,
                    deltaY,
                }),
            );
            totalLength += length;
            previousEnd = end;
            continue;
        }

        if (section.kind !== 'arc') {
            throw new TypeError(`sections[${index}] has an unknown kind.`);
        }

        const center = copyPoint(section.center, `sections[${index}].center`);

        assertFinite(section.radius, `sections[${index}].radius`);
        assertFinite(section.startAngle, `sections[${index}].startAngle`);
        assertFinite(section.sweepAngle, `sections[${index}].sweepAngle`);

        if (section.radius < 0) {
            throw new RangeError(`sections[${index}].radius must not be negative.`);
        }

        const start = copyPoint(
            arcPoint(center, section.radius, section.startAngle),
            `sections[${index}].start`,
        );

        assertContinuous(previousEnd, start, index);
        const length = section.radius * Math.abs(section.sweepAngle);

        if (!Number.isFinite(length)) {
            throw new RangeError(`sections[${index}] has a non-finite length.`);
        }

        const arc = Object.freeze({
            kind: 'arc' as const,
            center,
            radius: section.radius,
            startAngle: section.startAngle,
            sweepAngle: section.sweepAngle,
            length,
            cumulativeStart: totalLength,
        });

        prepared.push(arc);
        totalLength += length;
        previousEnd = copyPoint(
            arcPoint(center, section.radius, section.startAngle + section.sweepAngle),
            `sections[${index}].end`,
        );
    }

    if (!Number.isFinite(totalLength)) {
        throw new RangeError('Prepared path length must be finite.');
    }

    return Object.freeze({
        [preparedPathBrand]: true as const,
        sections: Object.freeze(prepared),
        length: totalLength,
    });
}

/** Samples a clamped distance and returns its position and forward unit tangent. */
export function samplePath(
    path: PreparedPath,
    requestedDistance: number,
): PathSample | undefined {
    assertPreparedPath(path);
    assertFinite(requestedDistance, 'requestedDistance');

    if (path.length === 0) {
        return undefined;
    }

    const distance = Math.max(0, Math.min(path.length, requestedDistance));

    for (let index = 0; index < path.sections.length; index += 1) {
        const section = path.sections[index]!;

        if (section.length === 0) {
            continue;
        }

        const sectionEnd = section.cumulativeStart + section.length;

        if (distance > sectionEnd && index < path.sections.length - 1) {
            continue;
        }

        const localDistance = Math.max(
            0,
            Math.min(section.length, distance - section.cumulativeStart),
        );

        if (section.kind === 'line') {
            const ratio = localDistance / section.length;

            return Object.freeze({
                position: Object.freeze({
                    x: section.start.x + section.deltaX * ratio,
                    y: section.start.y + section.deltaY * ratio,
                }),
                tangent: Object.freeze({
                    x: section.deltaX / section.length,
                    y: section.deltaY / section.length,
                }),
                distance,
                sectionIndex: index,
            });
        }

        const direction = Math.sign(section.sweepAngle);
        const angle = section.startAngle + direction * (localDistance / section.radius);

        return Object.freeze({
            position: arcPoint(section.center, section.radius, angle),
            tangent: Object.freeze({
                x: -Math.sin(angle) * direction,
                y: Math.cos(angle) * direction,
            }),
            distance,
            sectionIndex: index,
        });
    }

    return undefined;
}

/** Mutable per-entity path execution state. The referenced path is immutable. */
export interface PathFollowingState {
    path: PreparedPath | undefined;
    distance: number;
    speed: number;
    maxDistancePerUpdate: number;
    paused: boolean;
    arrived: boolean;
}

interface SavedPathFollowingState {
    readonly version: 1;
    readonly path: readonly PathSection[] | null;
    readonly distance: number;
    readonly speed: number;
    readonly maxDistancePerUpdate: number | null;
    readonly paused: boolean;
    readonly arrived: boolean;
}

const pathFollowingCodec: Codec<PathFollowingState> = {
    write(value): SavedPathFollowingState {
        validatePathFollowingState(value);

        return {
            version: 1,
            path: value.path ? serializePath(value.path) : null,
            distance: value.distance,
            speed: value.speed,
            maxDistancePerUpdate: Number.isFinite(value.maxDistancePerUpdate)
                ? value.maxDistancePerUpdate
                : null,
            paused: value.paused,
            arrived: value.arrived,
        };
    },
    read(value): PathFollowingState {
        if (!isRecord(value) || value.version !== 1) {
            throw new TypeError('PathFollowing snapshot has an unsupported version.');
        }

        assertOnlyKeys(
            value,
            [
                'version',
                'path',
                'distance',
                'speed',
                'maxDistancePerUpdate',
                'paused',
                'arrived',
            ],
            'PathFollowing snapshot',
        );

        const path =
            value.path === null ? undefined : preparePath(readSections(value.path));
        const state: PathFollowingState = {
            path,
            distance: readFiniteNumber(value.distance, 'distance'),
            speed: readNonNegativeNumber(value.speed, 'speed'),
            maxDistancePerUpdate:
                value.maxDistancePerUpdate === null
                    ? Number.POSITIVE_INFINITY
                    : readNonNegativeNumber(
                          value.maxDistancePerUpdate,
                          'maxDistancePerUpdate',
                      ),
            paused: readBoolean(value.paused, 'paused'),
            arrived: readBoolean(value.arrived, 'arrived'),
        };

        validatePathFollowingState(state);

        return state;
    },
};

/** Component holding prepared path and distance-based execution state. */
export const PathFollowing = component<PathFollowingState>(
    () => {
        return {
            path: undefined,
            distance: 0,
            speed: 0,
            maxDistancePerUpdate: Number.POSITIVE_INFINITY,
            paused: false,
            arrived: false,
        };
    },
    {
        name: 'path-following.state',
        stableId: '@forge-ecs/path-following/path-following@1',
        codec: pathFollowingCodec,
    },
);

/** Explicit ownership marker for the path-following executor. */
export const PathMovementTag = tag({
    name: 'path-following.movement',
    stableId: '@forge-ecs/path-following/path-movement@1',
});

/** Event emitted once when an assigned path reaches its final distance. */
export const PathArrivalEvent = event<{
    readonly entity: Entity;
    readonly path: PreparedPath;
}>({
    name: 'path-following.arrival',
});

/** Required movement speed and optional per-update distance ceiling. */
export interface PathFollowingOptions {
    readonly speed: number;
    readonly maxDistancePerUpdate?: number;
}

/** Assigns or replaces a path, resets its progress, and claims path movement ownership. */
export function followPath(
    entity: Entity,
    path: PreparedPath,
    options: PathFollowingOptions,
): void {
    assertPreparedPath(path);
    const speed = validateNonNegative(options.speed, 'speed');
    const maxDistancePerUpdate = validateDistanceLimit(
        options.maxDistancePerUpdate ?? Number.POSITIVE_INFINITY,
    );

    entity.delete(FreeMovementTag);
    entity.set(PathFollowing, {
        path,
        distance: 0,
        speed,
        maxDistancePerUpdate,
        paused: false,
        arrived: false,
    });
    entity.setTag(PathMovementTag);
}

/** Changes the persistent maximum distance an update may advance. */
export function setPathDistanceLimit(entity: Entity, distance: number): void {
    entity.ref(PathFollowing).maxDistancePerUpdate = validateDistanceLimit(distance);
}

/** Pauses path advancement without changing the saved distance. */
export function pausePathFollowing(entity: Entity): void {
    entity.ref(PathFollowing).paused = true;
}

/** Resumes path advancement from its saved distance. */
export function resumePathFollowing(entity: Entity): void {
    entity.ref(PathFollowing).paused = false;
}

/** Rejects conflicting free/path ownership before normal movement executors run. */
export function createPathMovementGuardSystem(): SystemFunction {
    return (_dt, world) => {
        world.query(all(FreeMovementTag, PathMovementTag))
            .forEach((entity) => {
                throw new Error(
                    `Entity ${entity.id} has both FreeMovementTag and PathMovementTag.`,
                );
            });
    };
}

/** Advances path-owned entities and emits one arrival event per path assignment. */
export function createPathFollowingSystem(): SystemFunction {
    return (dtSeconds, world) => {
        if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
            return;
        }

        world
            .query(all(Position, Rotation, PathFollowing, PathMovementTag))
            .forEachEntityComponents((entity) => {
                advancePath(world, entity, dtSeconds);
            });
    };
}

/** Advances one live path-owned entity without requiring the path system to run. */
export function advancePath(
    world: World,
    entity: Entity,
    dtSeconds: number,
    allowedDistance?: number,
): void {
    if (!world.isEntityAlive(entity)) {
        throw new Error('Path advance requires a live entity from the supplied world.');
    }

    if (entity.has(FreeMovementTag) && entity.has(PathMovementTag)) {
        throw new Error(
            `Entity ${entity.id} has both FreeMovementTag and PathMovementTag.`,
        );
    }

    if (!entity.has(PathMovementTag)) {
        return;
    }

    if (!entity.has(Position) || !entity.has(Rotation) || !entity.has(PathFollowing)) {
        throw new Error(
            'Path-owned entity requires Position, Rotation, and PathFollowing components.',
        );
    }

    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
        return;
    }

    const perCallLimit =
        allowedDistance === undefined
            ? Number.POSITIVE_INFINITY
            : validateDistanceLimit(allowedDistance);
    const following = entity.ref(PathFollowing);
    const path = following.path;

    if (!path || following.paused || following.arrived) {
        return;
    }

    if (path.length === 0) {
        completeArrival(entity, following, path, world);

        return;
    }

    const remainingDistance = Math.max(0, path.length - following.distance);
    const desiredDistance = following.speed * dtSeconds;
    const advance = Math.min(
        desiredDistance,
        following.maxDistancePerUpdate,
        perCallLimit,
        remainingDistance,
    );

    if (advance > 0) {
        const sample = samplePath(path, following.distance + advance);

        if (!sample) {
            throw new Error('A non-empty prepared path produced no sample.');
        }

        entity.ref(Position).x = sample.position.x;
        entity.ref(Position).y = sample.position.y;
        entity.ref(Rotation).angle = Math.atan2(sample.tangent.y, sample.tangent.x);
        following.distance = sample.distance;
    }

    if (following.distance >= path.length) {
        completeArrival(entity, following, path, world);
    }
}

/** Registers only path-owned types and systems; movement types remain movement's responsibility. */
export interface PathFollowingFeatureOptions {
    readonly order?: number;
}

/** Creates the path feature without registering a second movement feature. */
export function createPathFollowingFeature(
    options: PathFollowingFeatureOptions = {},
): FeatureDef {
    const order = options.order ?? 10;

    if (!Number.isFinite(order)) {
        throw new RangeError('Path-following feature order must be finite.');
    }

    return createFeature({
        registerTypes(world: World): void {
            world.types.component(PathFollowing)
                .tag(PathMovementTag);
        },

        registerSystems(world: World): void {
            world.systems
                .addUpdate(createPathMovementGuardSystem(), Number.MIN_SAFE_INTEGER)
                .addUpdate(createPathFollowingSystem(), order);
        },
    });
}

function completeArrival(
    entity: Entity,
    following: PathFollowingState,
    path: PreparedPath,
    world: World,
): void {
    if (following.arrived) {
        return;
    }

    following.distance = path.length;
    following.arrived = true;
    world.sendEvent(PathArrivalEvent, { entity, path });
}

function serializePath(path: PreparedPath): PathSection[] {
    return path.sections.map((section) => {
        if (section.kind === 'line') {
            return {
                kind: 'line',
                start: { x: section.start.x, y: section.start.y },
                end: { x: section.end.x, y: section.end.y },
            };
        }

        return {
            kind: 'arc',
            center: { x: section.center.x, y: section.center.y },
            radius: section.radius,
            startAngle: section.startAngle,
            sweepAngle: section.sweepAngle,
        };
    });
}

function readSections(value: unknown): PathSection[] {
    if (!Array.isArray(value)) {
        throw new TypeError('PathFollowing path must be null or an array of sections.');
    }

    return value.map((section, index): PathSection => {
        if (!isRecord(section)) {
            throw new TypeError(`Path section ${index} must be an object.`);
        }

        if (section.kind === 'line') {
            assertOnlyKeys(section, ['kind', 'start', 'end'], `Path section ${index}`);

            return {
                kind: 'line',
                start: readPoint(section.start, `sections[${index}].start`),
                end: readPoint(section.end, `sections[${index}].end`),
            };
        }

        if (section.kind === 'arc') {
            assertOnlyKeys(
                section,
                ['kind', 'center', 'radius', 'startAngle', 'sweepAngle'],
                `Path section ${index}`,
            );

            return {
                kind: 'arc',
                center: readPoint(section.center, `sections[${index}].center`),
                radius: readFiniteNumber(section.radius, `sections[${index}].radius`),
                startAngle: readFiniteNumber(
                    section.startAngle,
                    `sections[${index}].startAngle`,
                ),
                sweepAngle: readFiniteNumber(
                    section.sweepAngle,
                    `sections[${index}].sweepAngle`,
                ),
            };
        }

        throw new TypeError(`Path section ${index} has an unknown kind.`);
    });
}

function validatePathFollowingState(value: PathFollowingState): void {
    if (typeof value !== 'object' || value === null) {
        throw new TypeError('PathFollowing state must be an object.');
    }

    validateDistanceLimit(value.maxDistancePerUpdate);
    validateNonNegative(value.speed, 'speed');
    assertFinite(value.distance, 'distance');

    if (value.distance < 0) {
        throw new RangeError('distance must not be negative.');
    }

    if (typeof value.paused !== 'boolean' || typeof value.arrived !== 'boolean') {
        throw new TypeError('PathFollowing flags must be booleans.');
    }

    if (value.path === undefined) {
        if (value.distance !== 0 || value.arrived) {
            throw new RangeError(
                'A PathFollowing state without a path must have zero progress.',
            );
        }

        return;
    }

    if (value.path === null) {
        throw new TypeError('PathFollowing path must be prepared or undefined.');
    }

    assertPreparedPath(value.path);

    if (value.distance > value.path.length) {
        throw new RangeError('PathFollowing distance exceeds path length.');
    }

    if (value.arrived && value.distance !== value.path.length) {
        throw new RangeError('An arrived PathFollowing state must be at the path end.');
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readPoint(value: unknown, name: string): Point2D {
    if (!isRecord(value)) {
        throw new TypeError(`${name} must be a point object.`);
    }

    assertOnlyKeys(value, ['x', 'y'], name);

    return {
        x: readFiniteNumber(value.x, `${name}.x`),
        y: readFiniteNumber(value.y, `${name}.y`),
    };
}

function assertOnlyKeys(
    value: Record<string, unknown>,
    allowed: readonly string[],
    name: string,
): void {
    if (
        Object.keys(value)
            .some((key) => {
                return !allowed.includes(key);
            })
    ) {
        throw new TypeError(`${name} contains unsupported fields.`);
    }
}

function readFiniteNumber(value: unknown, name: string): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new TypeError(`${name} must be finite.`);
    }

    return value;
}

function readNonNegativeNumber(value: unknown, name: string): number {
    return validateNonNegative(readFiniteNumber(value, name), name);
}

function readBoolean(value: unknown, name: string): boolean {
    if (typeof value !== 'boolean') {
        throw new TypeError(`${name} must be a boolean.`);
    }

    return value;
}

function copyPoint(point: Point2D, name: string): Point2D {
    if (typeof point !== 'object' || point === null) {
        throw new TypeError(`${name} must be a point.`);
    }

    assertFinite(point.x, `${name}.x`);
    assertFinite(point.y, `${name}.y`);

    return Object.freeze({ x: point.x, y: point.y });
}

function arcPoint(center: Point2D, radius: number, angle: number): Point2D {
    return Object.freeze({
        x: center.x + radius * Math.cos(angle),
        y: center.y + radius * Math.sin(angle),
    });
}

function assertContinuous(
    previousEnd: Point2D | undefined,
    nextStart: Point2D,
    index: number,
): void {
    if (!previousEnd) {
        return;
    }

    const scale = Math.max(
        1,
        Math.abs(previousEnd.x),
        Math.abs(previousEnd.y),
        Math.abs(nextStart.x),
        Math.abs(nextStart.y),
    );
    const tolerance = CONTINUITY_ABSOLUTE_TOLERANCE + 8 * Number.EPSILON * scale;

    if (
        Math.hypot(nextStart.x - previousEnd.x, nextStart.y - previousEnd.y) > tolerance
    ) {
        throw new RangeError(
            `sections[${index}] is disconnected from the previous section.`,
        );
    }
}

function assertFinite(value: number, name: string): void {
    if (!Number.isFinite(value)) {
        throw new TypeError(`${name} must be finite.`);
    }
}

function validateNonNegative(value: number, name: string): number {
    assertFinite(value, name);

    if (value < 0) {
        throw new RangeError(`${name} must not be negative.`);
    }

    return value;
}

function validateDistanceLimit(value: number): number {
    if (value === Number.POSITIVE_INFINITY) {
        return value;
    }

    return validateNonNegative(value, 'maxDistancePerUpdate');
}

function assertPreparedPath(path: PreparedPath): void {
    if (
        typeof path !== 'object' ||
        path === null ||
        path[preparedPathBrand] !== true ||
        !Array.isArray(path.sections) ||
        !Number.isFinite(path.length) ||
        path.length < 0
    ) {
        throw new TypeError('path must be a PreparedPath returned by preparePath.');
    }
}
