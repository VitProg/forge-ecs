import type { Entity, EntityGID, World } from '@forge-ecs/core';
import type { SpatialIndex } from '@forge-ecs/spatial';
import type { Circle2D } from './geometry-2d.js';
import type { ContactGid, Vec2 } from './types.js';

/** Circle and linear displacement for one live entity in a spatial index. */
export interface SpatialCircleBody {
    readonly entity: Entity;
    readonly circle: Circle2D;
    readonly delta: Vec2;
}

/** Conservative bounds for all target bodies indexed at their starting centers. */
export interface SweptCircleBroadphaseOptions {
    readonly maxTargetRadius: number;
    readonly maxTargetDisplacement: number;
    readonly maxCandidatePairs?: number;
}

/** One unique unordered broadphase pair. */
export interface SweptCircleCandidatePair {
    readonly a: SpatialCircleBody;
    readonly b: SpatialCircleBody;
}

/**
 * Queries the existing point-center spatial index for complete swept-circle candidates.
 * The index must be synchronized to the starting centers of all supplied bodies.
 */
export function collectSweptCircleCandidates(
    world: World,
    spatial: Pick<SpatialIndex, 'queryCandidatesInto'>,
    bodies: readonly SpatialCircleBody[],
    options: SweptCircleBroadphaseOptions,
): readonly SweptCircleCandidatePair[] {
    validateBounds(options);
    const bodyByIdentity = new Map<string, SpatialCircleBody>();
    const orderedBodies = [...bodies];
    let ownerWorld: symbol | undefined;

    for (const body of orderedBodies) {
        validateBody(body);
        const gid = body.entity.gid;

        validateGid(gid);

        if (ownerWorld === undefined) {
            ownerWorld = gid.world;
        }

        if (ownerWorld !== gid.world) {
            throw new Error('All spatial contact bodies must belong to one World.');
        }

        if (body.circle.radius > options.maxTargetRadius) {
            throw new RangeError('Body radius exceeds maxTargetRadius.');
        }

        if (Math.hypot(body.delta.x, body.delta.y) > options.maxTargetDisplacement) {
            throw new RangeError('Body displacement exceeds maxTargetDisplacement.');
        }

        const live = world.resolve(gid);

        if (!live || !sameGid(live.gid, gid)) {
            throw new Error(
                'A spatial contact body is stale or belongs to another World.',
            );
        }

        const key = identityKey(gid);

        if (bodyByIdentity.has(key)) {
            throw new Error('Duplicate spatial contact body identity.');
        }

        bodyByIdentity.set(key, body);
    }

    const maxCandidatePairs = options.maxCandidatePairs ?? 1_000_000;

    if (!Number.isSafeInteger(maxCandidatePairs) || maxCandidatePairs < 0) {
        throw new RangeError('maxCandidatePairs must be a non-negative safe integer.');
    }

    const result: SweptCircleCandidatePair[] = [];
    const seenPairs = new Set<string>();
    const queryBuffer: Entity[] = [];

    for (const body of orderedBodies) {
        const halfDx = body.delta.x * 0.5;
        const halfDy = body.delta.y * 0.5;
        const queryCenter = {
            x: body.circle.center.x + halfDx,
            y: body.circle.center.y + halfDy,
        };
        const queryRadius =
            Math.hypot(halfDx, halfDy) +
            body.circle.radius +
            options.maxTargetRadius +
            options.maxTargetDisplacement;

        spatial.queryCandidatesInto(queryCenter, queryRadius, queryBuffer);

        let selfWasIndexed = false;

        for (const candidate of queryBuffer) {
            const candidateGid = candidate.gid;

            if (candidateGid.world !== ownerWorld) {
                throw new Error('Spatial index returned an entity from another World.');
            }

            const candidateKey = identityKey(candidateGid);

            if (candidateKey === identityKey(body.entity.gid)) {
                selfWasIndexed = true;
            }

            const other = bodyByIdentity.get(candidateKey);

            if (!other || candidateKey === identityKey(body.entity.gid)) {
                continue;
            }

            const [a, b] =
                compareGid(body.entity.gid, candidateGid) <= 0
                    ? [body, other]
                    : [other, body];
            const pairKey = `${identityKey(a.entity.gid)}>${identityKey(b.entity.gid)}`;

            if (seenPairs.has(pairKey)) {
                continue;
            }

            seenPairs.add(pairKey);

            if (result.length >= maxCandidatePairs) {
                throw new RangeError('Swept-circle candidate pair budget exceeded.');
            }

            result.push(Object.freeze({ a, b }));
        }

        if (!selfWasIndexed) {
            throw new Error(
                'Spatial index is stale or does not belong to the supplied World.',
            );
        }
    }

    return Object.freeze(result);
}

/** Copies core identity fields without changing the world token or numeric IDs. */
export function contactGidFromEntityGid(gid: EntityGID): ContactGid {
    validateGid(gid);

    return Object.freeze({
        world: gid.world,
        epoch: gid.epoch,
        id: gid.id,
        generation: gid.generation,
    });
}

function validateBounds(options: SweptCircleBroadphaseOptions): void {
    if (!Number.isFinite(options.maxTargetRadius) || options.maxTargetRadius < 0) {
        throw new RangeError('maxTargetRadius must be finite and non-negative.');
    }

    if (
        !Number.isFinite(options.maxTargetDisplacement) ||
        options.maxTargetDisplacement < 0
    ) {
        throw new RangeError('maxTargetDisplacement must be finite and non-negative.');
    }
}

function validateBody(body: SpatialCircleBody): void {
    if (!body || typeof body !== 'object' || !body.entity || !body.circle) {
        throw new TypeError('A spatial circle body requires entity and circle data.');
    }

    validatePoint(body.circle.center, 'circle center');
    validatePoint(body.delta, 'body displacement');

    if (!Number.isFinite(body.circle.radius) || body.circle.radius < 0) {
        throw new RangeError('Circle radius must be finite and non-negative.');
    }
}

function validatePoint(value: Vec2, name: string): void {
    if (!Number.isFinite(value.x) || !Number.isFinite(value.y)) {
        throw new TypeError(`${name} must contain finite coordinates.`);
    }
}

function validateGid(gid: EntityGID): void {
    if (
        typeof gid.world !== 'symbol' ||
        !Number.isSafeInteger(gid.epoch) ||
        gid.epoch < 0 ||
        !Number.isSafeInteger(gid.id) ||
        gid.id < 0 ||
        !Number.isSafeInteger(gid.generation) ||
        gid.generation < 0
    ) {
        throw new TypeError(
            'EntityGID contains an invalid world, epoch, id, or generation.',
        );
    }
}

function sameGid(left: EntityGID, right: EntityGID): boolean {
    return (
        left.world === right.world &&
        left.epoch === right.epoch &&
        left.id === right.id &&
        left.generation === right.generation
    );
}

function identityKey(gid: EntityGID): string {
    return `${gid.epoch}:${gid.id}:${gid.generation}`;
}

function compareGid(left: EntityGID, right: EntityGID): number {
    return (
        left.epoch - right.epoch ||
        left.id - right.id ||
        left.generation - right.generation
    );
}
