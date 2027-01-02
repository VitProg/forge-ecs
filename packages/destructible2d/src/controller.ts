import type { DestructionGid } from './types.js';
import {
    createPolygonSet,
    type ConvexDecomposition,
    type GeometryBackend,
    type Point2,
    type Polygon2,
    type PolygonSet,
    type Triangle2,
} from '@forge-geometry2d/core';
import type {
    DestructionApplyFailureReason,
    DestructionApplyResult,
    DestructionCommitEvent,
    DestructionControllerOptions,
    DestructionCutRequest,
    DestructionFailure,
    DestructionFragmentData,
    DestructionService,
    DestructionTargetSnapshot,
    DestructionTickResult,
    QueueCutResult,
} from './types.js';

interface TargetState {
    readonly sourceGid: DestructionGid;
    geometry: PolygonSet;
}

interface PendingBatch {
    readonly sourceGid: DestructionGid;
    readonly baseRevision: number;
    readonly cutters: PolygonSet[];
}

/** Deterministic staged destruction queue with immutable geometry commits. */
export class DestructionController implements DestructionService {
    private readonly targets = new Map<symbol, Map<string, TargetState>>();
    private readonly pendingByWorld = new Map<symbol, Map<string, PendingBatch>>();
    private readonly pendingOrder: PendingBatch[] = [];
    private readonly pendingApplyByWorld = new Map<symbol, Map<string, DestructionCommitEvent>>();
    private readonly pendingApplyOrder: DestructionCommitEvent[] = [];
    private queuedCuts = 0;
    private readonly maxQueuedCuts: number;
    private readonly maxPendingApplyEvents: number;

    public constructor(private readonly geometry: GeometryBackend, options: DestructionControllerOptions = {}) {
        this.maxQueuedCuts = options.maxQueuedCuts ?? 256;
        if (!Number.isSafeInteger(this.maxQueuedCuts) || this.maxQueuedCuts <= 0) {
            throw new RangeError('maxQueuedCuts must be a positive safe integer');
        }
        this.maxPendingApplyEvents = options.maxPendingApplyEvents ?? 256;
        if (!Number.isSafeInteger(this.maxPendingApplyEvents) || this.maxPendingApplyEvents <= 0) {
            throw new RangeError('maxPendingApplyEvents must be a positive safe integer');
        }
    }

    public registerTarget(sourceGid: DestructionGid, geometry: PolygonSet): void {
        validateGid(sourceGid);
        const source = copyGid(sourceGid);
        const snapshot = createPolygonSet(geometry.polygons, geometry.precision, geometry.revision);
        if (snapshot.precision.unitsPerUnit !== this.geometry.precision.unitsPerUnit) {
            throw new RangeError('target geometry precision does not match the backend');
        }
        const worldTargets = this.targets.get(source.world) ?? new Map<string, TargetState>();
        const key = gidKey(source);
        if (worldTargets.has(key)) throw new Error('destruction target is already registered');
        worldTargets.set(key, { sourceGid: source, geometry: snapshot });
        this.targets.set(source.world, worldTargets);
    }

    public unregisterTarget(sourceGid: DestructionGid): void {
        validateGid(sourceGid);
        const key = gidKey(sourceGid);
        const worldTargets = this.targets.get(sourceGid.world);
        worldTargets?.delete(key);
        if (worldTargets?.size === 0) this.targets.delete(sourceGid.world);

        const worldBatches = this.pendingByWorld.get(sourceGid.world);
        const batch = worldBatches?.get(key);
        if (batch) {
            this.queuedCuts -= batch.cutters.length;
            worldBatches!.delete(key);
            removeReference(this.pendingOrder, batch);
        }
        if (worldBatches?.size === 0) this.pendingByWorld.delete(sourceGid.world);
        this.removePendingApply(sourceGid.world, key);
    }

    public queueCut(request: DestructionCutRequest): QueueCutResult {
        validateGid(request.sourceGid);
        if (!Number.isSafeInteger(request.baseRevision) || request.baseRevision < 0) {
            throw new RangeError('baseRevision must be a non-negative safe integer');
        }
        const source = copyGid(request.sourceGid);
        const key = gidKey(source);
        const state = this.targets.get(source.world)?.get(key);
        if (!state) return Object.freeze({ accepted: false, reason: 'missing-target' });
        if (this.pendingApplyByWorld.get(source.world)?.has(key)) {
            return Object.freeze({ accepted: false, reason: 'pending-apply' });
        }
        if (state.geometry.revision !== request.baseRevision) {
            return Object.freeze({ accepted: false, reason: 'stale-revision' });
        }
        if (this.queuedCuts >= this.maxQueuedCuts) {
            return Object.freeze({ accepted: false, reason: 'queue-full' });
        }
        const cutter = createPolygonSet(request.cutter.polygons, request.cutter.precision, request.cutter.revision);
        if (cutter.precision.unitsPerUnit !== this.geometry.precision.unitsPerUnit) {
            throw new RangeError('cutter geometry precision does not match the backend');
        }

        let worldBatches = this.pendingByWorld.get(source.world);
        if (!worldBatches) {
            worldBatches = new Map<string, PendingBatch>();
            this.pendingByWorld.set(source.world, worldBatches);
        }
        let batch = worldBatches.get(key);
        if (batch && batch.baseRevision !== request.baseRevision) {
            return Object.freeze({ accepted: false, reason: 'stale-revision' });
        }
        if (!batch) {
            batch = { sourceGid: source, baseRevision: request.baseRevision, cutters: [] };
            worldBatches.set(key, batch);
            this.pendingOrder.push(batch);
        }
        batch.cutters.push(cutter);
        this.queuedCuts += 1;
        return Object.freeze({ accepted: true, queuedCuts: batch.cutters.length });
    }

    public processTick(tick: number, maxTargets: number): DestructionTickResult {
        if (!Number.isSafeInteger(tick) || tick < 0) throw new RangeError('tick must be a non-negative safe integer');
        if (!Number.isSafeInteger(maxTargets) || maxTargets < 0) {
            throw new RangeError('maxTargets must be a non-negative safe integer');
        }

        const events: DestructionCommitEvent[] = [...this.pendingApplyOrder];
        const failures: DestructionFailure[] = [];
        let processedTargets = 0;
        while (processedTargets < maxTargets && this.pendingOrder.length > 0 &&
            this.pendingApplyOrder.length < this.maxPendingApplyEvents) {
            const batch = this.pendingOrder.shift()!;
            this.removeBatch(batch);
            processedTargets += 1;
            const state = this.targets.get(batch.sourceGid.world)?.get(gidKey(batch.sourceGid));
            if (!state) {
                failures.push(makeFailure(batch, 'missing-target'));
                continue;
            }
            if (state.geometry.revision !== batch.baseRevision) {
                failures.push(makeFailure(batch, 'stale-revision'));
                continue;
            }

            try {
                const cutter = this.geometry.union(batch.cutters);
                const result = this.geometry.difference(state.geometry, cutter);
                if (result.revision !== batch.baseRevision + 1) {
                    throw new Error('geometry backend returned an unexpected revision');
                }
                const fragments = result.polygons.map((polygon) => makeFragment(
                    this.geometry,
                    batch.sourceGid,
                    batch.baseRevision,
                    result.revision,
                    polygon,
                    result.precision,
                ));
                const type = fragments.length === 0 ? 'destroyed' : fragments.length > 1 ? 'split' : 'carved';
                const event = Object.freeze({
                    type,
                    tick,
                    sourceGid: batch.sourceGid,
                    baseRevision: batch.baseRevision,
                    revision: result.revision,
                    fragments: Object.freeze(fragments),
                }) as DestructionCommitEvent;
                this.stageApply(event);
                events.push(event);
            } catch {
                failures.push(makeFailure(batch, 'geometry-failed'));
            }
        }
        return Object.freeze({
            processedTargets,
            deferredTargets: this.pendingOrder.length,
            pendingApplyEvents: this.pendingApplyOrder.length,
            events: Object.freeze(events),
            failures: Object.freeze(failures),
        });
    }

    public acknowledgeApply(
        event: DestructionCommitEvent,
        fragmentGids: readonly DestructionGid[],
    ): DestructionApplyResult {
        if (!isValidGid(event.sourceGid)) return rejectApply('unknown-commit');
        const source = event.sourceGid;
        const key = gidKey(source);
        const pending = this.pendingApplyByWorld.get(source.world)?.get(key);
        if (pending !== event) return rejectApply('unknown-commit');
        const state = this.targets.get(source.world)?.get(key);
        if (!state || state.geometry.revision !== event.baseRevision) return rejectApply('stale-source');
        if (fragmentGids.length !== event.fragments.length) return rejectApply('fragment-count-mismatch');
        if (event.revision !== event.baseRevision + 1) return rejectApply('unknown-commit');

        const copiedGids: DestructionGid[] = [];
        const seen = new Set<string>();
        for (const fragmentGid of fragmentGids) {
            if (!isValidGid(fragmentGid) || fragmentGid.world !== source.world || fragmentGid.epoch !== source.epoch) {
                return rejectApply('fragment-identity-invalid');
            }
            const fragmentKey = gidKey(fragmentGid);
            if (seen.has(fragmentKey)) return rejectApply('fragment-identity-invalid');
            seen.add(fragmentKey);
            copiedGids.push(copyGid(fragmentGid));
        }

        if (event.type === 'carved') {
            if (copiedGids.length !== 1 || !sameGid(copiedGids[0]!, source)) {
                return rejectApply('fragment-identity-invalid');
            }
        } else if (event.type === 'split') {
            if (copiedGids.length < 2 || copiedGids.some((gid) => sameGid(gid, source))) {
                return rejectApply('fragment-identity-invalid');
            }
        } else if (copiedGids.length !== 0) {
            return rejectApply('fragment-identity-invalid');
        }

        const normalized = event.fragments.map((fragment) => recenterGeometry(fragment));
        if (event.type === 'split') {
            for (const gid of copiedGids) {
                if (this.targets.get(gid.world)?.has(gidKey(gid))) return rejectApply('fragment-already-registered');
            }
        }

        const targets: DestructionTargetSnapshot[] = [];
        if (event.type === 'carved') {
            state.geometry = normalized[0]!;
            targets.push(Object.freeze({ sourceGid: state.sourceGid, geometry: state.geometry }));
        } else if (event.type === 'split') {
            this.deleteTarget(source);
            for (let index = 0; index < copiedGids.length; index += 1) {
                const gid = copiedGids[index]!;
                const geometry = normalized[index]!;
                const targetState = { sourceGid: gid, geometry };
                const worldTargets = this.targets.get(gid.world) ?? new Map<string, TargetState>();
                worldTargets.set(gidKey(gid), targetState);
                this.targets.set(gid.world, worldTargets);
                targets.push(Object.freeze({ sourceGid: gid, geometry }));
            }
        } else {
            this.deleteTarget(source);
        }
        this.removePendingApply(source.world, key);
        return Object.freeze({ accepted: true, targets: Object.freeze(targets) });
    }

    public getTarget(sourceGid: DestructionGid): DestructionTargetSnapshot | undefined {
        validateGid(sourceGid);
        const state = this.targets.get(sourceGid.world)?.get(gidKey(sourceGid));
        return state ? Object.freeze({ sourceGid: state.sourceGid, geometry: state.geometry }) : undefined;
    }

    public clear(): void {
        this.targets.clear();
        this.pendingByWorld.clear();
        this.pendingOrder.length = 0;
        this.pendingApplyByWorld.clear();
        this.pendingApplyOrder.length = 0;
        this.queuedCuts = 0;
    }

    private stageApply(event: DestructionCommitEvent): void {
        const key = gidKey(event.sourceGid);
        let worldEvents = this.pendingApplyByWorld.get(event.sourceGid.world);
        if (!worldEvents) {
            worldEvents = new Map<string, DestructionCommitEvent>();
            this.pendingApplyByWorld.set(event.sourceGid.world, worldEvents);
        }
        worldEvents.set(key, event);
        this.pendingApplyOrder.push(event);
    }

    private removePendingApply(world: symbol, key: string): void {
        const worldEvents = this.pendingApplyByWorld.get(world);
        const event = worldEvents?.get(key);
        if (!event) return;
        worldEvents!.delete(key);
        if (worldEvents!.size === 0) this.pendingApplyByWorld.delete(world);
        removeReference(this.pendingApplyOrder, event);
    }

    private removeBatch(batch: PendingBatch): void {
        const worldBatches = this.pendingByWorld.get(batch.sourceGid.world);
        if (worldBatches?.get(gidKey(batch.sourceGid)) === batch) {
            worldBatches.delete(gidKey(batch.sourceGid));
            if (worldBatches.size === 0) this.pendingByWorld.delete(batch.sourceGid.world);
        }
        this.queuedCuts -= batch.cutters.length;
    }

    private deleteTarget(sourceGid: DestructionGid): void {
        const worldTargets = this.targets.get(sourceGid.world);
        worldTargets?.delete(gidKey(sourceGid));
        if (worldTargets?.size === 0) this.targets.delete(sourceGid.world);
    }
}

function makeFragment(
    backend: GeometryBackend,
    sourceGid: DestructionGid,
    sourceRevision: number,
    revision: number,
    polygon: Polygon2,
    precision: PolygonSet['precision'],
): DestructionFragmentData {
    const geometry = createPolygonSet([polygon], precision, revision);
    const triangulation = backend.triangulate(geometry);
    const decomposition: ConvexDecomposition = backend.decomposeConvex(geometry);
    return Object.freeze({
        sourceGid,
        sourceRevision,
        revision,
        geometry,
        triangles: triangulation.triangles,
        convexPieces: decomposition.pieces,
        centerOfMassLocal: centroid(polygon),
    });
}

function recenterGeometry(fragment: DestructionFragmentData): PolygonSet {
    const center = fragment.centerOfMassLocal;
    const polygons = fragment.geometry.polygons.map((polygon) => ({
        outer: polygon.outer.map((point) => ({ x: point.x - center.x, y: point.y - center.y })),
        holes: polygon.holes.map((ring) => ring.map((point) => ({ x: point.x - center.x, y: point.y - center.y }))),
    }));
    return createPolygonSet(polygons, fragment.geometry.precision, fragment.revision);
}

function centroid(polygon: Polygon2): Point2 {
    let area = 0;
    let weightedX = 0;
    let weightedY = 0;
    for (const ring of [polygon.outer, ...polygon.holes]) {
        let ringAreaTwice = 0;
        let centroidXTerm = 0;
        let centroidYTerm = 0;
        for (let index = 0; index < ring.length; index += 1) {
            const current = ring[index]!;
            const next = ring[(index + 1) % ring.length]!;
            const cross = current.x * next.y - next.x * current.y;
            ringAreaTwice += cross;
            centroidXTerm += (current.x + next.x) * cross;
            centroidYTerm += (current.y + next.y) * cross;
        }
        const ringArea = ringAreaTwice / 2;
        if (ringArea !== 0) {
            weightedX += centroidXTerm / 6;
            weightedY += centroidYTerm / 6;
            area += ringArea;
        }
    }
    if (!Number.isFinite(area) || area <= 0) throw new Error('fragment has no positive filled area');
    const point = Object.freeze({ x: weightedX / area, y: weightedY / area });
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) throw new Error('fragment center of mass is invalid');
    return point;
}

function copyGid(gid: DestructionGid): DestructionGid {
    return Object.freeze({ world: gid.world, epoch: gid.epoch, id: gid.id, generation: gid.generation });
}

function isValidGid(gid: DestructionGid): boolean {
    return typeof gid.world === 'symbol' && Number.isSafeInteger(gid.epoch) && gid.epoch >= 0 &&
        Number.isSafeInteger(gid.id) && gid.id >= 0 && Number.isSafeInteger(gid.generation) && gid.generation >= 0;
}

function validateGid(gid: DestructionGid): void {
    if (!isValidGid(gid)) throw new RangeError('sourceGid must contain the exact finite ECS identity');
}

function sameGid(left: DestructionGid, right: DestructionGid): boolean {
    return left.world === right.world && left.epoch === right.epoch && left.id === right.id && left.generation === right.generation;
}

function gidKey(gid: DestructionGid): string {
    return `${gid.epoch}:${gid.id}:${gid.generation}`;
}

function removeReference<T>(values: T[], target: T): void {
    const index = values.indexOf(target);
    if (index >= 0) values.splice(index, 1);
}

function rejectApply(reason: DestructionApplyFailureReason): DestructionApplyResult {
    return Object.freeze({ accepted: false, reason });
}

function makeFailure(batch: PendingBatch, reason: DestructionFailure['reason']): DestructionFailure {
    return Object.freeze({ sourceGid: batch.sourceGid, baseRevision: batch.baseRevision, reason });
}
