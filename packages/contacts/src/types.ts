/** Transport identity for an entity; adapters should copy all four fields. */
export interface ContactGid {
    readonly world: symbol;
    readonly epoch: number;
    readonly id: number;
    readonly generation: number;
}

/** A finite 2D vector. */
export interface Vec2 {
    readonly x: number;
    readonly y: number;
}

/** Contact geometry copied into immutable transition records; normal points from A to B. */
export interface ContactGeometry {
    readonly normal: Vec2;
    readonly point: Vec2;
    readonly penetration: number;
}

/** Whether endpoint order is semantically significant. */
export type PairMode = 'undirected' | 'directed';

/** Why a pair ended after a complete frame. */
export type ExitReason = 'separated' | 'disabled' | 'removed' | 'destroyed';

/** Immutable event emitted at a successfully committed frame boundary. */
export interface ContactTransition {
    readonly type: 'enter' | 'stay' | 'exit';
    readonly a: ContactGid;
    readonly b: ContactGid;
    readonly frame: number;
    readonly duration: number;
    readonly geometry: ContactGeometry;
    readonly reason?: ExitReason;
}

/** Result of ending a frame. Overflow aborts the whole frame. */
export interface EndFrameResult {
    readonly committed: boolean;
    readonly reason?: 'event-overflow';
    readonly events: readonly ContactTransition[];
}

/** Read-only projection of an active pair. */
export interface ContactSnapshot {
    readonly a: ContactGid;
    readonly b: ContactGid;
    readonly startedFrame: number;
    readonly duration: number;
    readonly geometry: ContactGeometry;
}
