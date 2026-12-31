/** Pointer coordinates normalized to CSS pixels for a selection gesture. */
export interface PointerSelectionSample {
    readonly pointerId: number;
    readonly x: number;
    readonly y: number;
}

/** Shared gesture policy. A tap emits only when its matching up stays within the threshold. */
export type PointerSelectionPolicy =
    | { readonly mode: 'pointerdown' }
    | { readonly mode: 'tap'; readonly movementThresholdPx?: number };

/** Tracks a short, uncancelled pointer gesture before selection is emitted. */
export interface PointerSelectionGesture {
    pointerDown(sample: PointerSelectionSample): void;
    pointerMove(sample: PointerSelectionSample): void;
    pointerUp(sample: PointerSelectionSample): boolean;
    pointerCancel(pointerId: number): void;
}

/** Creates the shared tap policy used by the Pixi 2D and 3D adapters. */
export function createPointerSelectionGesture(
    movementThresholdPx = 5,
): PointerSelectionGesture {
    if (!Number.isFinite(movementThresholdPx) || movementThresholdPx < 0) {
        throw new RangeError(
            'Pointer movement threshold must be a finite non-negative number.',
        );
    }

    const active = new Map<
        number,
        { readonly x: number; readonly y: number; moved: boolean }
    >();
    const suppressed = new Set<number>();

    return {
        pointerDown(sample): void {
            if (suppressed.size > 0) {
                suppressed.add(sample.pointerId);

                return;
            }

            if (active.size > 0) {
                for (const pointerId of active.keys()) {
                    suppressed.add(pointerId);
                }

                active.clear();
                suppressed.add(sample.pointerId);

                return;
            }

            active.set(sample.pointerId, { x: sample.x, y: sample.y, moved: false });
        },

        pointerMove(sample): void {
            const start = active.get(sample.pointerId);

            if (!start) {
                return;
            }

            if (
                Math.hypot(sample.x - start.x, sample.y - start.y) > movementThresholdPx
            ) {
                start.moved = true;
            }
        },

        pointerUp(sample): boolean {
            if (suppressed.delete(sample.pointerId)) {
                return false;
            }

            const start = active.get(sample.pointerId);

            if (!start) {
                return false;
            }

            active.delete(sample.pointerId);

            return (
                !start.moved &&
                Math.hypot(sample.x - start.x, sample.y - start.y) <= movementThresholdPx
            );
        },

        pointerCancel(pointerId): void {
            active.delete(pointerId);
            suppressed.delete(pointerId);
        },
    };
}
