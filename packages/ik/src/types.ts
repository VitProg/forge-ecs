export const MAX_CHAIN_SEGMENTS = 4096;
export const MAX_SOLVER_ITERATIONS = 256;

/** A point in a Cartesian 2D coordinate system. */
export interface Point2D {
    readonly x: number;
    readonly y: number;
}

/** One link and its signed turn limits relative to the preceding link. */
export interface ChainSegment2DOptions {
    readonly length: number;
    readonly minAngle: number;
    readonly maxAngle: number;
}

/** Configuration copied when a chain is created. */
export interface CreateChain2DOptions {
    readonly base: Point2D;
    readonly baseDirection: Point2D;
    readonly segments: readonly ChainSegment2DOptions[];
}

/** Per-call solver limits. */
export interface SolveOptions {
    readonly maxIterations?: number;
    readonly tolerance?: number;
}

/** A fresh summary of one solve call. */
export interface SolveResult {
    readonly reached: boolean;
    readonly error: number;
    readonly iterations: number;
}

/** A fixed-size 2D chain with an anchored base. */
export interface Chain2D {
    readonly base: Point2D;
    readonly jointCount: number;
    readonly segmentCount: number;
    setBase(base: Point2D): void;
    getJoint(index: number): Point2D;
    resetPose(): void;
    solve(target: Point2D, options?: SolveOptions): SolveResult;
}
