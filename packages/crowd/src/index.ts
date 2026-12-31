import { F32, numericComponent } from '@forge-ecs/core';
import type { Entity, EntityGID, World } from '@forge-ecs/core';
import { Position } from '@forge-ecs/movement';
import { createSpatialIndex } from '@forge-ecs/spatial';
import type { Point2D, SpatialIndex } from '@forge-ecs/spatial';

const EPSILON = 1e-6;
const SIDE_SWITCH_PENALTY_FACTOR = 0.1;

/** Body size and local avoidance priority used by crowd resolution. */
export const CrowdBody = numericComponent(
    { radius: F32, personalClearance: F32, priority: F32 },
    { name: 'crowd.body', stableId: '@forge-ecs/crowd/body@1' },
);

/** Optional corridor constraints for one desired movement. */
export interface CrowdCorridor {
    readonly origin: Point2D;
    readonly tangent: Point2D;
    readonly halfWidth: number;
    readonly maxLateralAdjustment: number;
    readonly preferredSide?: -1 | 1;
}

/** Input to local crowd movement resolution. */
export interface CrowdResolveRequest {
    readonly desiredMovement: Point2D;
    readonly maxLateralAdjustment: number;
    readonly corridor?: CrowdCorridor;
}

/** Reason that the requested movement was reduced or held. */
export type CrowdBlockedReason = 'none' | 'neighbor' | 'corridor' | 'zero-movement';

/** Allowed movement vector. The caller applies it to Position. */
export interface CrowdResolution {
    readonly movement: Point2D;
    readonly blockedReason: CrowdBlockedReason;
    readonly neighborCount: number;
}

/** Observation emitted after an entity has made no meaningful displacement. */
export interface CrowdStuckObservation {
    readonly gid: EntityGID;
    readonly secondsWithoutProgress: number;
    readonly position: Point2D;
}

/** Configuration for detecting prolonged absence of actual ECS displacement. */
export interface CrowdProgressObserverOptions {
    readonly stuckAfterSeconds: number;
    readonly minimumProgressDistance?: number;
}

/** Caller-owned observation of actual movement, without any recovery policy. */
export interface CrowdProgressObserver {
    /** Samples an entity after its movement owner has applied the current step. */
    observe(entity: Entity, dtSeconds: number): CrowdStuckObservation | undefined;
    /** Clears timers and rebases live tracked identities to their current positions. */
    reset(): void;
    /** Removes one exact entity generation from observation. */
    remove(entity: Entity): boolean;
    /** Clears all tracked identities while leaving the observer usable. */
    clear(): void;
    /** Closes this observer and clears its per-world state. */
    dispose(): void;
}

/** Crowd index limits. Bounds make broadphase query cost explicit. */
export interface CrowdResolverOptions {
    readonly cellSize: number;
    readonly maxBodyRadius: number;
    readonly maxPersonalClearance: number;
    readonly maxCellsPerQuery?: number;
}

/** World-bound local crowd resolver backed by the shared spatial index. */
export interface CrowdResolver {
    /** Rebuilds the index from the supplied world's live entities. */
    sync(entities: Iterable<Entity>): void;
    /** Clears all indexed positions. */
    clear(): void;
    /** Removes one exact entity identity from the index. */
    remove(entity: Entity): boolean;
    /** Reads current position and upserts one entity into the index. */
    update(entity: Entity): void;
    /** Computes a bounded allowed movement without mutating ECS position. */
    resolve(entity: Entity, request: CrowdResolveRequest): CrowdResolution;
    /** Disposes the underlying world-bound spatial index. */
    dispose(): void;
}

/** Registers the numeric body component used by crowd queries. */
export function registerCrowdTypes(world: World): void {
    world.types.component(CrowdBody);
}

/** Creates a local movement resolver bound to one ForgeECS world. */
export function createCrowdResolver(
    world: World,
    options: CrowdResolverOptions,
): CrowdResolver {
    assertPositiveFinite(options.cellSize, 'cellSize');
    assertNonNegativeFinite(options.maxBodyRadius, 'maxBodyRadius');
    assertNonNegativeFinite(options.maxPersonalClearance, 'maxPersonalClearance');
    const cellSize = options.cellSize;
    // Bounds use the same precision as CrowdBody so an exact configured limit is accepted.
    const maxBodyRadius = Math.fround(options.maxBodyRadius);
    const maxPersonalClearance = Math.fround(options.maxPersonalClearance);

    assertNonNegativeFinite(maxBodyRadius, 'maxBodyRadius in F32');
    assertNonNegativeFinite(maxPersonalClearance, 'maxPersonalClearance in F32');

    const indexOptions = {
        position: Position,
        readPosition(position: Point2D) {
            return position;
        },
        cellSize,
        ...(options.maxCellsPerQuery === undefined
            ? {}
            : { maxCellsPerQuery: options.maxCellsPerQuery }),
    };
    const index: SpatialIndex = createSpatialIndex(world, indexOptions);
    const candidateBuffer: Entity[] = [];
    const preferredSides = new Map<
        string,
        { readonly gid: EntityGID; readonly side: -1 | 1 }
    >();

    const readBody = (
        entity: Entity,
    ): Readonly<{ radius: number; personalClearance: number; priority: number }> => {
        if (!entity.has(CrowdBody)) {
            throw new Error('Crowd entity is missing CrowdBody.');
        }

        const body = entity.read(CrowdBody);

        assertNonNegativeFinite(body.radius, 'CrowdBody.radius');
        assertNonNegativeFinite(body.personalClearance, 'CrowdBody.personalClearance');
        assertFinite(body.priority, 'CrowdBody.priority');

        if (body.radius > maxBodyRadius) {
            throw new RangeError('CrowdBody.radius exceeds maxBodyRadius.');
        }

        if (body.personalClearance > maxPersonalClearance) {
            throw new RangeError(
                'CrowdBody.personalClearance exceeds maxPersonalClearance.',
            );
        }

        return body;
    };

    const assertWorldEntity = (entity: Entity): void => {
        if (!world.isEntityAlive(entity)) {
            throw new Error('Crowd resolver cannot use a stale or foreign entity.');
        }

        if (!entity.has(Position)) {
            throw new Error('Crowd entity is missing movement.Position.');
        }
    };

    const pruneStalePreferredSides = (): void => {
        for (const [key, choice] of preferredSides) {
            if (!world.resolve(choice.gid)) {
                preferredSides.delete(key);
            }
        }
    };

    return {
        sync(entities): void {
            index.clear();
            preferredSides.clear();

            for (const entity of entities) {
                assertWorldEntity(entity);
                readBody(entity);
                index.update(entity);
            }
        },

        clear(): void {
            index.clear();
            preferredSides.clear();
        },

        remove(entity): boolean {
            preferredSides.delete(gidKey(entity.gid));

            return index.remove(entity);
        },

        update(entity): void {
            assertWorldEntity(entity);
            readBody(entity);
            index.update(entity);
        },

        resolve(entity, request): CrowdResolution {
            assertWorldEntity(entity);
            pruneStalePreferredSides();

            const body = readBody(entity);

            validateRequest(request);
            const current = entity.read(Position);
            const desiredLength = Math.hypot(
                request.desiredMovement.x,
                request.desiredMovement.y,
            );

            if (desiredLength <= EPSILON) {
                return {
                    movement: { x: 0, y: 0 },
                    blockedReason: 'zero-movement',
                    neighborCount: 0,
                };
            }

            const corridor = request.corridor;
            const tangent = corridor ? normalize(corridor.tangent) : undefined;
            const normal = tangent ? { x: -tangent.y, y: tangent.x } : undefined;
            const maximumLateralAdjustment = corridor
                ? Math.min(request.maxLateralAdjustment, corridor.maxLateralAdjustment)
                : request.maxLateralAdjustment;

            const entityKey = gidKey(entity.gid);
            const storedSide =
                corridor?.preferredSide === undefined
                    ? preferredSides.get(entityKey)?.side
                    : undefined;
            const preferredSide =
                corridor?.preferredSide ?? storedSide ?? (entity.id % 2 === 0 ? 1 : -1);
            const movementDirection = {
                x: request.desiredMovement.x / desiredLength,
                y: request.desiredMovement.y / desiredLength,
            };
            const movementNormal = {
                x: -movementDirection.y,
                y: movementDirection.x,
            };
            const candidateRadius =
                desiredLength +
                maximumLateralAdjustment +
                body.radius +
                maxBodyRadius +
                body.personalClearance +
                maxPersonalClearance;

            index.queryCandidatesInto(current, candidateRadius, candidateBuffer, {
                exclude: entity,
            });

            const neighbors: Array<{
                readonly entity: Entity;
                readonly position: Point2D;
                readonly radius: number;
                readonly clearance: number;
            }> = [];

            for (const candidate of candidateBuffer) {
                if (!candidate.has(Position) || !candidate.has(CrowdBody)) {
                    continue;
                }

                const candidateBody = readBody(candidate);
                const candidatePosition = candidate.read(Position);
                const separation = Math.hypot(
                    candidatePosition.x - current.x,
                    candidatePosition.y - current.y,
                );
                const contactDistance =
                    body.radius +
                    candidateBody.radius +
                    (body.personalClearance + candidateBody.personalClearance) * 0.5;

                if (separation <= candidateRadius + contactDistance) {
                    neighbors.push({
                        entity: candidate,
                        position: { x: candidatePosition.x, y: candidatePosition.y },
                        radius: candidateBody.radius,
                        clearance: candidateBody.personalClearance,
                    });
                }
            }

            neighbors.sort((left, right) => {
                const priorityDifference =
                    right.entity.read(CrowdBody).priority -
                    left.entity.read(CrowdBody).priority;

                return priorityDifference || left.entity.id - right.entity.id;
            });

            const maximumLateralStep = Math.min(maximumLateralAdjustment, desiredLength);
            const lateralStep = Math.min(maximumLateralStep, desiredLength * 0.5);
            const offsets = uniqueOffsets([
                0,
                preferredSide * lateralStep,
                -preferredSide * lateralStep,
                preferredSide * maximumLateralStep,
                -preferredSide * maximumLateralStep,
            ]);
            let sawCorridorCandidate = false;
            let chosen: Point2D | undefined;
            let chosenSide: -1 | 1 | undefined;
            let bestCost = Number.POSITIVE_INFINITY;

            for (const lateralOffset of offsets) {
                const forwardDistance = Math.sqrt(
                    Math.max(
                        0,
                        desiredLength * desiredLength - lateralOffset * lateralOffset,
                    ),
                );
                const candidate = {
                    x:
                        current.x +
                        movementDirection.x * forwardDistance +
                        movementNormal.x * lateralOffset,
                    y:
                        current.y +
                        movementDirection.y * forwardDistance +
                        movementNormal.y * lateralOffset,
                };

                if (corridor && tangent && normal) {
                    if (
                        !isAllowedCorridorMove(
                            current,
                            candidate,
                            body.radius,
                            corridor,
                            tangent,
                            normal,
                        )
                    ) {
                        continue;
                    }
                }

                sawCorridorCandidate = true;
                const collides = neighbors.some((neighbor) => {
                    const requiredDistance =
                        body.radius +
                        neighbor.radius +
                        (body.personalClearance + neighbor.clearance) * 0.5;
                    const startDistance = distance(current, neighbor.position);
                    const sweptDistance = distanceToSegment(
                        current,
                        candidate,
                        neighbor.position,
                    );
                    const endDistance = distance(candidate, neighbor.position);

                    if (startDistance < requiredDistance - EPSILON) {
                        return endDistance <= startDistance + EPSILON;
                    }

                    return sweptDistance < requiredDistance - EPSILON;
                });

                if (collides) {
                    continue;
                }

                const movement = {
                    x: candidate.x - current.x,
                    y: candidate.y - current.y,
                };
                const preferenceCost =
                    lateralOffset === 0 ? 0 : Math.abs(lateralOffset) * 0.05;
                const sideSwitchPenalty =
                    storedSide !== undefined && lateralOffset * storedSide < -EPSILON
                        ? maximumLateralStep * SIDE_SWITCH_PENALTY_FACTOR
                        : 0;
                const cost =
                    distance(candidate, {
                        x: current.x + request.desiredMovement.x,
                        y: current.y + request.desiredMovement.y,
                    }) +
                    preferenceCost +
                    sideSwitchPenalty;

                if (cost < bestCost) {
                    bestCost = cost;
                    chosen = movement;
                    chosenSide =
                        lateralOffset > EPSILON
                            ? 1
                            : lateralOffset < -EPSILON
                              ? -1
                              : undefined;
                }
            }

            if (!chosen) {
                return {
                    movement: { x: 0, y: 0 },
                    blockedReason: sawCorridorCandidate ? 'neighbor' : 'corridor',
                    neighborCount: neighbors.length,
                };
            }

            if (chosenSide !== undefined && corridor?.preferredSide === undefined) {
                preferredSides.set(entityKey, { gid: entity.gid, side: chosenSide });
            }

            return {
                movement: chosen,
                blockedReason: 'none',
                neighborCount: neighbors.length,
            };
        },

        dispose(): void {
            preferredSides.clear();
            index.dispose();
        },
    };
}

/** Creates a per-world observer that reports prolonged lack of actual displacement. */
export function createCrowdProgressObserver(
    world: World,
    options: CrowdProgressObserverOptions,
): CrowdProgressObserver {
    assertPositiveFinite(options.stuckAfterSeconds, 'stuckAfterSeconds');
    const minimumProgressDistance = options.minimumProgressDistance ?? 0.001;

    assertPositiveFinite(minimumProgressDistance, 'minimumProgressDistance');

    interface ProgressState {
        readonly gid: EntityGID;
        lastX: number;
        lastY: number;
        distanceSinceProgress: number;
        secondsWithoutProgress: number;
        reported: boolean;
    }

    const states = new Map<string, ProgressState>();
    let disposed = false;

    const assertUsable = (): void => {
        if (disposed) {
            throw new Error('Crowd progress observer has been disposed.');
        }
    };

    return {
        observe(entity, dtSeconds): CrowdStuckObservation | undefined {
            assertUsable();

            if (!world.isEntityAlive(entity)) {
                throw new Error(
                    'Crowd progress observer cannot use a stale or foreign entity.',
                );
            }

            if (!entity.has(Position)) {
                throw new Error(
                    'Crowd progress observer entity is missing movement.Position.',
                );
            }

            assertNonNegativeFinite(dtSeconds, 'dtSeconds');

            const position = entity.read(Position);

            assertFinite(position.x, 'Position.x');
            assertFinite(position.y, 'Position.y');
            const key = gidKey(entity.gid);
            let state = states.get(key);

            if (!state) {
                state = {
                    gid: entity.gid,
                    lastX: position.x,
                    lastY: position.y,
                    distanceSinceProgress: 0,
                    secondsWithoutProgress: 0,
                    reported: false,
                };
                states.set(key, state);

                return undefined;
            }

            const displacement = Math.hypot(
                position.x - state.lastX,
                position.y - state.lastY,
            );

            state.lastX = position.x;
            state.lastY = position.y;
            state.distanceSinceProgress += displacement;

            if (state.distanceSinceProgress >= minimumProgressDistance) {
                state.distanceSinceProgress = 0;
                state.secondsWithoutProgress = 0;
                state.reported = false;

                return undefined;
            }

            state.secondsWithoutProgress += dtSeconds;

            if (
                state.reported ||
                state.secondsWithoutProgress < options.stuckAfterSeconds
            ) {
                return undefined;
            }

            state.reported = true;

            return {
                gid: state.gid,
                secondsWithoutProgress: state.secondsWithoutProgress,
                position: { x: position.x, y: position.y },
            };
        },

        reset(): void {
            assertUsable();

            for (const [key, state] of states) {
                const entity = world.resolve(state.gid);

                if (!entity || !entity.has(Position)) {
                    states.delete(key);
                    continue;
                }

                const position = entity.read(Position);

                state.lastX = position.x;
                state.lastY = position.y;
                state.distanceSinceProgress = 0;
                state.secondsWithoutProgress = 0;
                state.reported = false;
            }
        },

        remove(entity): boolean {
            assertUsable();

            return states.delete(gidKey(entity.gid));
        },

        clear(): void {
            assertUsable();
            states.clear();
        },

        dispose(): void {
            if (disposed) {
                return;
            }

            states.clear();
            disposed = true;
        },
    };
}

/** Sorts one world's entities by body priority, then by local entity id. */
export function orderByCrowdPriority(entities: readonly Entity[]): Entity[] {
    const result = [...entities];
    const world = result[0]?.gid.world;

    for (const entity of result) {
        if (entity.gid.world !== world) {
            throw new Error('Crowd priority ordering requires entities from one world.');
        }
    }

    result.sort((left, right) => {
        const priorityDifference = readCrowdPriority(right) - readCrowdPriority(left);

        return priorityDifference || left.id - right.id;
    });

    return result;
}

/** World-bound allocator for stable, reusable integer slots. */
export interface StableSlotAllocator {
    acquire(groupKey: string, entity: Entity): number;
    release(groupKey: string, entity: Entity): boolean;
    getSlot(groupKey: string, entity: Entity): number | undefined;
    pruneStale(): number;
    clear(): void;
}

/** Creates stable slots scoped to exact live entity identities in one world. */
export function createStableSlotAllocator(world: World): StableSlotAllocator {
    const groups = new Map<
        string,
        Map<string, { readonly gid: EntityGID; readonly slot: number }>
    >();

    const prune = (): number => {
        let removed = 0;

        for (const [groupKey, group] of groups) {
            for (const [identity, reservation] of group) {
                if (!world.resolve(reservation.gid)) {
                    group.delete(identity);
                    removed += 1;
                }
            }

            if (group.size === 0) {
                groups.delete(groupKey);
            }
        }

        return removed;
    };

    const assertEntity = (entity: Entity): void => {
        if (!world.isEntityAlive(entity)) {
            throw new Error('Stable slots require a live entity from their bound world.');
        }
    };

    return {
        acquire(groupKey, entity): number {
            assertString(groupKey, 'groupKey');
            assertEntity(entity);
            prune();
            const group = groups.get(groupKey) ?? new Map();
            const identity = gidKey(entity.gid);
            const existing = group.get(identity);

            if (existing) {
                return existing.slot;
            }

            const occupied = new Set(
                [...group.values()].map((reservation) => {
                    return reservation.slot;
                }),
            );
            let slot = 0;

            while (occupied.has(slot)) {
                slot += 1;
            }

            group.set(identity, { gid: entity.gid, slot });
            groups.set(groupKey, group);

            return slot;
        },

        release(groupKey, entity): boolean {
            const group = groups.get(groupKey);
            const identity = gidKey(entity.gid);
            const existing = group?.get(identity);

            if (!existing || existing.gid.world !== entity.gid.world) {
                return false;
            }

            const removed = group?.delete(identity) ?? false;

            if (group?.size === 0) {
                groups.delete(groupKey);
            }

            return removed;
        },

        getSlot(groupKey, entity): number | undefined {
            prune();
            const group = groups.get(groupKey);
            const existing = group?.get(gidKey(entity.gid));

            return existing?.gid.world === entity.gid.world ? existing.slot : undefined;
        },

        pruneStale(): number {
            return prune();
        },

        clear(): void {
            groups.clear();
        },
    };
}

/** Computes a stable point behind an anchor along its supplied tangent. */
export function stableSlotPosition(
    anchor: Point2D,
    tangent: Point2D,
    slot: number,
    spacing: number,
    maxDistance = Number.POSITIVE_INFINITY,
): Point2D | undefined {
    validatePoint(anchor, 'anchor');
    validatePoint(tangent, 'tangent');
    assertNonNegativeFinite(slot, 'slot');

    if (!Number.isInteger(slot)) {
        throw new RangeError('slot must be a non-negative integer.');
    }

    assertPositiveFinite(spacing, 'spacing');

    if (Number.isNaN(maxDistance) || maxDistance < 0) {
        throw new RangeError('maxDistance must be non-negative.');
    }

    const tangentLength = Math.hypot(tangent.x, tangent.y);

    if (tangentLength <= EPSILON) {
        return undefined;
    }

    const offset = slot * spacing;

    if (offset > maxDistance) {
        return undefined;
    }

    return {
        x: anchor.x - (tangent.x / tangentLength) * offset,
        y: anchor.y - (tangent.y / tangentLength) * offset,
    };
}

function isAllowedCorridorMove(
    current: Point2D,
    candidate: Point2D,
    bodyRadius: number,
    corridor: CrowdCorridor,
    tangent: Point2D,
    normal: Point2D,
): boolean {
    const safeHalfWidth = corridor.halfWidth - bodyRadius;

    if (safeHalfWidth < 0) {
        return false;
    }

    const currentOffset = dot(subtract(current, corridor.origin), normal);
    const candidateOffset = dot(subtract(candidate, corridor.origin), normal);
    const candidateWithin = Math.abs(candidateOffset) <= safeHalfWidth + EPSILON;
    const lateralChange = Math.abs(candidateOffset - currentOffset);

    if (lateralChange > corridor.maxLateralAdjustment + EPSILON) {
        return false;
    }

    if (Math.abs(currentOffset) > safeHalfWidth + EPSILON) {
        return (
            Math.abs(candidateOffset) < Math.abs(currentOffset) - EPSILON &&
            Math.abs(candidateOffset) <= Math.abs(currentOffset) + EPSILON
        );
    }

    if (!candidateWithin) {
        return false;
    }

    const currentAlong = dot(subtract(current, corridor.origin), tangent);
    const candidateAlong = dot(subtract(candidate, corridor.origin), tangent);

    return Number.isFinite(currentAlong) && Number.isFinite(candidateAlong);
}

function validateRequest(request: CrowdResolveRequest): void {
    validatePoint(request.desiredMovement, 'desiredMovement');
    assertNonNegativeFinite(request.maxLateralAdjustment, 'maxLateralAdjustment');

    if (request.corridor) {
        validatePoint(request.corridor.origin, 'corridor.origin');
        validatePoint(request.corridor.tangent, 'corridor.tangent');
        assertPositiveFinite(request.corridor.halfWidth, 'corridor.halfWidth');
        assertNonNegativeFinite(
            request.corridor.maxLateralAdjustment,
            'corridor.maxLateralAdjustment',
        );
    }
}

function readCrowdPriority(entity: Entity): number {
    if (!entity.has(CrowdBody)) {
        throw new Error('Crowd priority ordering requires CrowdBody on every entity.');
    }

    const priority = entity.read(CrowdBody).priority;

    assertFinite(priority, 'CrowdBody.priority');

    return priority;
}

function normalize(point: Point2D): Point2D {
    const length = Math.hypot(point.x, point.y);

    if (length <= EPSILON) {
        throw new RangeError('corridor.tangent must be non-zero.');
    }

    return { x: point.x / length, y: point.y / length };
}

function subtract(left: Point2D, right: Point2D): Point2D {
    return { x: left.x - right.x, y: left.y - right.y };
}

function dot(left: Point2D, right: Point2D): number {
    return left.x * right.x + left.y * right.y;
}

function distance(left: Point2D, right: Point2D): number {
    return Math.hypot(left.x - right.x, left.y - right.y);
}

function distanceToSegment(start: Point2D, end: Point2D, point: Point2D): number {
    const segmentX = end.x - start.x;
    const segmentY = end.y - start.y;
    const segmentLengthSquared = segmentX * segmentX + segmentY * segmentY;

    if (segmentLengthSquared <= EPSILON * EPSILON) {
        return distance(start, point);
    }

    const projection = Math.max(
        0,
        Math.min(
            1,
            ((point.x - start.x) * segmentX + (point.y - start.y) * segmentY) /
                segmentLengthSquared,
        ),
    );

    return distance(
        { x: start.x + segmentX * projection, y: start.y + segmentY * projection },
        point,
    );
}

function uniqueOffsets(values: readonly number[]): number[] {
    return [...new Set(values)];
}

function validatePoint(value: Point2D, name: string): void {
    if (
        typeof value !== 'object' ||
        value === null ||
        !Number.isFinite(value.x) ||
        !Number.isFinite(value.y)
    ) {
        throw new TypeError(`${name} must contain finite x and y values.`);
    }
}

function assertPositiveFinite(value: number, name: string): void {
    if (!Number.isFinite(value) || value <= 0) {
        throw new RangeError(`${name} must be a positive finite number.`);
    }
}

function assertNonNegativeFinite(value: number, name: string): void {
    if (!Number.isFinite(value) || value < 0) {
        throw new RangeError(`${name} must be a non-negative finite number.`);
    }
}

function assertFinite(value: number, name: string): void {
    if (!Number.isFinite(value)) {
        throw new RangeError(`${name} must be finite.`);
    }
}

function assertString(value: string, name: string): void {
    if (typeof value !== 'string' || value.length === 0) {
        throw new TypeError(`${name} must be a non-empty string.`);
    }
}

function gidKey(gid: EntityGID): string {
    return `${String(gid.world)}:${gid.epoch}:${gid.id}:${gid.generation}`;
}
