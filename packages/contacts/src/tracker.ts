import type {
    ContactGid,
    ContactGeometry,
    ContactSnapshot,
    ContactTransition,
    EndFrameResult,
    ExitReason,
    PairMode,
} from './types.js';

interface PairRecord {
    readonly a: ContactGid;
    readonly b: ContactGid;
    readonly startedFrame: number;
    readonly duration: number;
    readonly geometry: ContactGeometry;
}

interface Submission {
    readonly key: string;
    readonly a: ContactGid;
    readonly b: ContactGid;
    readonly geometry: ContactGeometry;
}

/** Options for a backend-neutral contact pair tracker. */
export interface ContactTrackerOptions {
    readonly mode?: PairMode;
    readonly maxEventsPerFrame?: number;
}

/** Complete-frame lifecycle tracker for exact entity identities. */
export class ContactTracker {
    private readonly mode: PairMode;

    private readonly maxEventsPerFrame: number;

    private readonly worldTokens = new Map<symbol, number>();

    private nextWorldToken = 1;

    private active = new Map<string, PairRecord>();

    private staged = new Map<string, Submission>();

    private exclusions = new Map<string, ExitReason>();

    private frame = 0;

    private dt = 0;

    private inFrame = false;

    /** Creates a tracker with optional directed keys and an atomic event limit. */
    public constructor(options: ContactTrackerOptions = {}) {
        this.mode = options.mode ?? 'undirected';
        this.maxEventsPerFrame = options.maxEventsPerFrame ?? 100_000;

        if (!Number.isSafeInteger(this.maxEventsPerFrame) || this.maxEventsPerFrame < 0) {
            throw new RangeError('maxEventsPerFrame must be a non-negative safe integer');
        }
    }

    /** Begins a staging frame. Existing pairs remain visible until commit. */
    public beginFrame(dtSeconds: number): void {
        if (this.inFrame) {
            throw new Error('A contact frame is already in progress');
        }

        if (!Number.isFinite(dtSeconds) || dtSeconds < 0) {
            throw new RangeError('dtSeconds must be finite and non-negative');
        }

        this.dt = dtSeconds;
        this.staged.clear();
        this.exclusions.clear();
        this.inFrame = true;
    }

    /** Stages one exact result; its normal points from the submitted A to B. */
    public submit(a: ContactGid, b: ContactGid, geometry: ContactGeometry): void {
        this.assertFrame();
        validateGid(a);
        validateGid(b);

        if (sameGid(a, b)) {
            throw new RangeError('A contact pair must have distinct endpoints');
        }

        const normalized = this.normalizePair(a, b);
        const key = this.pairKey(normalized.a, normalized.b);
        const copiedGeometry = copyGeometry(geometry);
        const orderedGeometry =
            normalized.a === a
                ? copiedGeometry
                : Object.freeze({
                      normal: Object.freeze({
                          x: -copiedGeometry.normal.x,
                          y: -copiedGeometry.normal.y,
                      }),
                      point: copiedGeometry.point,
                      penetration: copiedGeometry.penetration,
                  });

        this.staged.set(key, {
            key,
            a: copyGid(normalized.a),
            b: copyGid(normalized.b),
            geometry: orderedGeometry,
        });
        this.exclusions.delete(key);
    }

    /** Stages an explicit end reason for a pair that will not be submitted. */
    public exclude(a: ContactGid, b: ContactGid, reason: ExitReason): void {
        this.assertFrame();
        validateGid(a);
        validateGid(b);
        validateExitReason(reason);

        if (sameGid(a, b)) {
            throw new RangeError('A contact pair must have distinct endpoints');
        }

        const normalized = this.normalizePair(a, b);
        const key = this.pairKey(normalized.a, normalized.b);

        if (!this.staged.has(key)) {
            this.exclusions.set(key, reason);
        }
    }

    /** Commits the whole frame, or leaves all active state unchanged on overflow. */
    public endFrame(): EndFrameResult {
        this.assertFrame();
        const nextFrame = this.frame + 1;
        const events: ContactTransition[] = [];

        for (const [key, incoming] of this.staged) {
            const previous = this.active.get(key);

            events.push(
                transition(
                    previous ? 'stay' : 'enter',
                    incoming.a,
                    incoming.b,
                    nextFrame,
                    previous ? previous.duration + this.dt : 0,
                    incoming.geometry,
                ),
            );
        }

        for (const [key, previous] of this.active) {
            if (this.staged.has(key)) {
                continue;
            }

            events.push(
                transition(
                    'exit',
                    previous.a,
                    previous.b,
                    nextFrame,
                    previous.duration + this.dt,
                    previous.geometry,
                    this.exclusions.get(key) ?? 'separated',
                ),
            );
        }

        this.inFrame = false;

        if (events.length > this.maxEventsPerFrame) {
            this.staged.clear();
            this.exclusions.clear();

            return Object.freeze({
                committed: false,
                reason: 'event-overflow',
                events: Object.freeze([]),
            });
        }

        const nextActive = new Map<string, PairRecord>();

        for (const [key, incoming] of this.staged) {
            const previous = this.active.get(key);

            nextActive.set(
                key,
                Object.freeze({
                    a: incoming.a,
                    b: incoming.b,
                    startedFrame: previous?.startedFrame ?? nextFrame,
                    duration: previous ? previous.duration + this.dt : 0,
                    geometry: incoming.geometry,
                }),
            );
        }

        this.active = nextActive;
        this.staged.clear();
        this.frame = nextFrame;
        this.exclusions.clear();

        if (this.active.size === 0) {
            this.worldTokens.clear();
            this.nextWorldToken = 1;
        }

        return Object.freeze({ committed: true, events: Object.freeze(events) });
    }

    /** Aborts the staging frame without changing active pairs or emitting exits. */
    public abortFrame(): void {
        this.assertFrame();
        this.inFrame = false;
        this.staged.clear();
        this.exclusions.clear();
    }

    /** Returns at most limit copied snapshots in active insertion order. */
    public snapshot(limit: number): readonly ContactSnapshot[] {
        if (!Number.isSafeInteger(limit) || limit < 0) {
            throw new RangeError('limit must be a non-negative safe integer');
        }

        const result: ContactSnapshot[] = [];

        for (const pair of this.active.values()) {
            if (result.length >= limit) {
                break;
            }

            result.push(
                Object.freeze({
                    a: copyGid(pair.a),
                    b: copyGid(pair.b),
                    startedFrame: pair.startedFrame,
                    duration: pair.duration,
                    geometry: copyGeometry(pair.geometry),
                }),
            );
        }

        return Object.freeze(result);
    }

    /** Number of active pairs in the last committed frame. */
    public get activePairCount(): number {
        return this.active.size;
    }

    /** Committed frame index. */
    public get frameIndex(): number {
        return this.frame;
    }

    /** Clears derived state without creating exit transitions. */
    public clear(): void {
        this.active.clear();
        this.staged.clear();
        this.exclusions.clear();
        this.inFrame = false;
        this.dt = 0;
        this.frame = 0;
        this.worldTokens.clear();
        this.nextWorldToken = 1;
    }

    private normalizePair(
        a: ContactGid,
        b: ContactGid,
    ): { a: ContactGid; b: ContactGid } {
        return this.mode === 'directed' || this.compareGid(a, b) <= 0
            ? { a, b }
            : { a: b, b: a };
    }

    private pairKey(a: ContactGid, b: ContactGid): string {
        const encode = (gid: ContactGid): string => {
            return `${this.worldToken(gid.world)}|${gid.epoch}|${gid.id}|${gid.generation}`;
        };

        return `${encode(a)}>${encode(b)}${this.mode === 'directed' ? ':d' : ':u'}`;
    }

    private compareGid(a: ContactGid, b: ContactGid): number {
        if (a.world !== b.world) {
            return this.worldToken(a.world) - this.worldToken(b.world);
        }

        return a.epoch - b.epoch || a.id - b.id || a.generation - b.generation;
    }

    private worldToken(world: symbol): number {
        let token = this.worldTokens.get(world);

        if (token === undefined) {
            token = this.nextWorldToken++;
            this.worldTokens.set(world, token);
        }

        return token;
    }

    private assertFrame(): void {
        if (!this.inFrame) {
            throw new Error('Call beginFrame before staging contact data');
        }
    }
}

function transition(
    type: ContactTransition['type'],
    a: ContactGid,
    b: ContactGid,
    frame: number,
    duration: number,
    geometry: ContactGeometry,
    reason?: ExitReason,
): ContactTransition {
    const base = {
        type,
        a: copyGid(a),
        b: copyGid(b),
        frame,
        duration,
        geometry: copyGeometry(geometry),
    };

    return Object.freeze(reason ? { ...base, reason } : base);
}

function validateGid(gid: ContactGid): void {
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
            'ContactGid must contain a symbol world and non-negative safe integer fields',
        );
    }
}

function validateExitReason(reason: ExitReason): void {
    if (
        reason !== 'separated' &&
        reason !== 'disabled' &&
        reason !== 'removed' &&
        reason !== 'destroyed'
    ) {
        throw new TypeError(
            'Exit reason must be separated, disabled, removed, or destroyed',
        );
    }
}

function sameGid(a: ContactGid, b: ContactGid): boolean {
    return (
        a.world === b.world &&
        a.epoch === b.epoch &&
        a.id === b.id &&
        a.generation === b.generation
    );
}

function copyGid(gid: ContactGid): ContactGid {
    return Object.freeze({
        world: gid.world,
        epoch: gid.epoch,
        id: gid.id,
        generation: gid.generation,
    });
}

function copyGeometry(value: ContactGeometry): ContactGeometry {
    const values = [
        value.normal.x,
        value.normal.y,
        value.point.x,
        value.point.y,
        value.penetration,
    ];

    if (
        values.some((item) => {
            return !Number.isFinite(item);
        }) ||
        value.penetration < 0
    ) {
        throw new TypeError(
            'Contact geometry must contain finite values and non-negative penetration',
        );
    }

    const normalLength = Math.hypot(value.normal.x, value.normal.y);

    if (Math.abs(normalLength - 1) > 1e-6) {
        throw new TypeError('Contact normal must be a unit vector');
    }

    return Object.freeze({
        normal: Object.freeze({ x: value.normal.x, y: value.normal.y }),
        point: Object.freeze({ x: value.point.x, y: value.point.y }),
        penetration: value.penetration,
    });
}
