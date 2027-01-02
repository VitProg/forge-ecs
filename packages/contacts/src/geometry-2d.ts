import type { Vec2 } from './types.js';

/** Circle defined by a center and non-negative radius. */
export interface Circle2D {
    readonly center: Vec2;
    readonly radius: number;
}

/** Axis-aligned box defined by minimum and maximum corners. */
export interface Aabb2D {
    readonly min: Vec2;
    readonly max: Vec2;
}

/** First swept-circle contact. Normal points outward from target toward moving circle. */
export interface SweepHit2D {
    readonly toi: number;
    readonly point: Vec2;
    readonly normal: Vec2;
}

/** Checks two circles including exact tangency. */
export function circlesOverlap(a: Circle2D, b: Circle2D): boolean {
    validateCircle(a);
    validateCircle(b);
    const dx = b.center.x - a.center.x;
    const dy = b.center.y - a.center.y;
    const radius = a.radius + b.radius;

    return dx * dx + dy * dy <= radius * radius;
}

/** Checks a circle against an axis-aligned box including exact tangency. */
export function circleAabbOverlap(circle: Circle2D, box: Aabb2D): boolean {
    validateCircle(circle);
    validateAabb(box);
    const x = clamp(circle.center.x, box.min.x, box.max.x);
    const y = clamp(circle.center.y, box.min.y, box.max.y);
    const dx = circle.center.x - x;
    const dy = circle.center.y - y;

    return dx * dx + dy * dy <= circle.radius * circle.radius;
}

/** Checks two axis-aligned boxes including edge contact. */
export function aabbsOverlap(a: Aabb2D, b: Aabb2D): boolean {
    validateAabb(a);
    validateAabb(b);

    return (
        a.min.x <= b.max.x &&
        a.max.x >= b.min.x &&
        a.min.y <= b.max.y &&
        a.max.y >= b.min.y
    );
}

/**
 * Sweeps moving against target by solving relative motion. The hit normal points
 * from target toward moving, so negate it when submitting (moving, target) to ContactTracker.
 */
export function sweepCircleCircle(
    moving: Circle2D,
    movingDelta: Vec2,
    target: Circle2D,
    targetDelta: Vec2 = { x: 0, y: 0 },
): SweepHit2D | undefined {
    validateCircle(moving);
    validateCircle(target);
    validateVec(movingDelta);
    validateVec(targetDelta);
    const px = moving.center.x - target.center.x;
    const py = moving.center.y - target.center.y;
    const vx = movingDelta.x - targetDelta.x;
    const vy = movingDelta.y - targetDelta.y;
    const radius = moving.radius + target.radius;
    const c = px * px + py * py - radius * radius;

    if (c <= 0) {
        return makeSweepHit(
            0,
            moving.center.x,
            moving.center.y,
            moving.radius,
            px,
            py,
            vx,
            vy,
        );
    }

    const aa = vx * vx + vy * vy;

    if (aa === 0) {
        return undefined;
    }

    const bb = 2 * (px * vx + py * vy);
    const discriminant = bb * bb - 4 * aa * c;

    if (discriminant < 0) {
        return undefined;
    }

    const toi = (-bb - Math.sqrt(discriminant)) / (2 * aa);

    if (toi < 0 || toi > 1) {
        return undefined;
    }

    const cx = moving.center.x + movingDelta.x * toi;
    const cy = moving.center.y + movingDelta.y * toi;
    const tx = target.center.x + targetDelta.x * toi;
    const ty = target.center.y + targetDelta.y * toi;

    return makeSweepHit(toi, cx, cy, moving.radius, cx - tx, cy - ty, vx, vy);
}

function makeSweepHit(
    toi: number,
    x: number,
    y: number,
    radius: number,
    nx: number,
    ny: number,
    vx: number,
    vy: number,
): SweepHit2D {
    const length = Math.hypot(nx, ny);
    const normal =
        length > 0
            ? { x: nx / length, y: ny / length }
            : Math.hypot(vx, vy) > 0
              ? { x: -vx / Math.hypot(vx, vy), y: -vy / Math.hypot(vx, vy) }
              : { x: 1, y: 0 };

    return Object.freeze({
        toi,
        point: Object.freeze({ x: x - normal.x * radius, y: y - normal.y * radius }),
        normal: Object.freeze(normal),
    });
}

function validateCircle(circle: Circle2D): void {
    validateVec(circle.center);

    if (!Number.isFinite(circle.radius) || circle.radius < 0) {
        throw new RangeError('Circle radius must be finite and non-negative');
    }
}
function validateAabb(box: Aabb2D): void {
    validateVec(box.min);
    validateVec(box.max);

    if (box.min.x > box.max.x || box.min.y > box.max.y) {
        throw new RangeError('AABB min must not exceed max');
    }
}
function validateVec(value: Vec2): void {
    if (!Number.isFinite(value.x) || !Number.isFinite(value.y)) {
        throw new TypeError('Vector coordinates must be finite');
    }
}
function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}
