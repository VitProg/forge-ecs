import type {
    ConvexPiece2,
    GeometryBackend,
    PolygonSet,
    Point2,
    Triangle2,
} from '@forge-geometry2d/core';

/** Exact transport identity compatible with Core EntityGID without importing Core at runtime. */
export interface DestructionGid {
    readonly world: symbol;
    readonly epoch: number;
    readonly id: number;
    readonly generation: number;
}

/** A local-space geometry revision owned by one exact ECS entity identity. */
export interface DestructionTargetSnapshot {
    readonly sourceGid: DestructionGid;
    readonly geometry: PolygonSet;
}

/** One local-space cutter queued against the source revision the hit observed. */
export interface DestructionCutRequest {
    readonly sourceGid: DestructionGid;
    readonly baseRevision: number;
    readonly cutter: PolygonSet;
}

/** Geometry and mass center for one connected fragment, before physics/render apply. */
export interface DestructionFragmentData {
    readonly sourceGid: DestructionGid;
    readonly sourceRevision: number;
    readonly revision: number;
    /** PolygonSet and all geometry arrays are in the pre-apply source-local XY frame. */
    readonly geometry: PolygonSet;
    readonly triangles: readonly Triangle2[];
    readonly convexPieces: readonly ConvexPiece2[];
    /** Offset from source body origin to this fragment's center of mass. */
    readonly centerOfMassLocal: Point2;
}

/** Fully staged output for one atomic asteroid geometry commit. */
export interface DestructionCommitEvent {
    readonly type: 'carved' | 'split' | 'destroyed';
    readonly tick: number;
    readonly sourceGid: DestructionGid;
    readonly baseRevision: number;
    readonly revision: number;
    readonly fragments: readonly DestructionFragmentData[];
}

export type DestructionApplyFailureReason =
    | 'unknown-commit'
    | 'stale-source'
    | 'fragment-count-mismatch'
    | 'fragment-identity-invalid'
    | 'fragment-already-registered';

export type DestructionApplyResult =
    | { readonly accepted: true; readonly targets: readonly DestructionTargetSnapshot[] }
    | { readonly accepted: false; readonly reason: DestructionApplyFailureReason };

export interface DestructionFailure {
    readonly sourceGid: DestructionGid;
    readonly baseRevision: number;
    readonly reason: 'missing-target' | 'stale-revision' | 'geometry-failed';
}

export interface DestructionTickResult {
    readonly processedTargets: number;
    readonly deferredTargets: number;
    /** Prepared commits waiting for successful physics/application acknowledgement. */
    readonly pendingApplyEvents: number;
    readonly events: readonly DestructionCommitEvent[];
    readonly failures: readonly DestructionFailure[];
}

export type QueueCutResult =
    | { readonly accepted: true; readonly queuedCuts: number }
    | { readonly accepted: false; readonly reason: 'missing-target' | 'stale-revision' | 'queue-full' | 'pending-apply' };

export interface DestructionControllerOptions {
    /** Maximum queued cutter requests across all targets. */
    readonly maxQueuedCuts?: number;
    /** Maximum staged commits waiting for host acknowledgement. */
    readonly maxPendingApplyEvents?: number;
}

/**
 * Resolves cut requests in deterministic target batches. Each dirty target performs at most one
 * union of cutters and one difference per processing pass. No physics or rendering state is owned.
 */
export interface DestructionService {
    registerTarget(sourceGid: DestructionGid, geometry: PolygonSet): void;
    unregisterTarget(sourceGid: DestructionGid): void;
    queueCut(request: DestructionCutRequest): QueueCutResult;
    processTick(tick: number, maxTargets: number): DestructionTickResult;
    acknowledgeApply(event: DestructionCommitEvent, fragmentGids: readonly DestructionGid[]): DestructionApplyResult;
    getTarget(sourceGid: DestructionGid): DestructionTargetSnapshot | undefined;
    clear(): void;
}

export type { GeometryBackend };
