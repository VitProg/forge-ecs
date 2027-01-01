import type { Renderer } from 'pixi.js';
import {
    Pixi3DRenderContexts,
    createPixi3DRenderContextList,
    type Pixi3DRenderContext,
    type Pixi3DBounds,
    type Pixi3DInspectionHighlight,
} from './render-context.js';

export {
    Pixi3DRenderContexts,
    type Pixi3DRenderContext,
    type Pixi3DBounds,
    type Pixi3DInspectionHighlight,
    type Pixi3DInspectionTarget,
} from './render-context.js';
import {
    all,
    component,
    createFeature,
    event,
    none,
    tag,
    type Entity,
    type EntityGID,
    type ComponentDef,
    type CallOnceSystem,
    type SystemFunction,
} from '@forge-ecs/core';
import { BatchedMesh3D, Container3D, Matrix4, Mesh3D, Quaternion } from '@pixi/3d';
import type {
    Destroy3DOptions,
    PointData3D,
    Pointer3DEvent,
    View3D,
    Geometry3D,
} from '@pixi/3d';
import {
    createPointerSelectionGesture,
    type PointerSelectionPolicy,
    type PointerSelectionSample,
} from '@forge-ecs/pixi/pointer-selection';

/** Lazily creates a diagnostic outline for a custom or feature-owned 3D scene. */
export async function createPixi3DInspectionHighlight(
    parent: Container3D,
): Promise<Pixi3DInspectionHighlight> {
    const { createInspectionHighlight } = await import('./inspection-highlight.js');

    return createInspectionHighlight(parent);
}

/** A 3D Pixi scene node owned directly by one ECS entity. */
export type Pixi3DDisplayObject = Container3D | Mesh3D;

/** A local pose with logical X/Y coordinates and optional height and Euler angles in radians. */
export interface Pixi3DPose {
    readonly x: number;
    readonly y: number;
    readonly height?: number;
    readonly yaw?: number;
    readonly pitch?: number;
    readonly roll?: number;
    readonly scale?: number | Pixi3DScale;
    readonly quaternion?: Pixi3DQuaternion;
}

/** Local-space quaternion shape used by component bindings. */
export interface Pixi3DQuaternion {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly w: number;
}

/** Ordinary or numeric component data with a 3D position shape. */
export interface Pixi3DPosition {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** Logical planar position shape mapped to world X/Z by `plane: 'xz'`. */
export interface Pixi3DPlanarPosition {
    readonly x: number;
    readonly y: number;
}

/** Euler XYZ rotation values in radians. */
export interface Pixi3DEulerRotation {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** Logical planar heading in radians, converted to world yaw for local +X forward. */
export interface Pixi3DPlanarRotation {
    readonly angle: number;
}

/** XYZ scale component shape. */
export interface Pixi3DScaleComponent {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** Per-axis scale for a 3D pose. */
export interface Pixi3DScale {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** A copied 3D world position returned by a mapping adapter. */
export interface Pixi3DWorldPosition extends PointData3D {}

/** Registers a partially constructed root for rollback if its factory throws. */
export interface Pixi3DCreationScope {
    track(root: Pixi3DDisplayObject, destroy?: (root: Pixi3DDisplayObject) => void): void;
}

/** Creates one entity-owned root. Shared geometry and materials remain externally owned. */
export interface Pixi3DVisualData {
    readonly create: (entity: Entity, scope: Pixi3DCreationScope) => Pixi3DDisplayObject;
    readonly destroy?: (root: Pixi3DDisplayObject) => void;
}

/** Runtime reference to the entity-owned 3D root. */
export interface Pixi3DViewData {
    root: Pixi3DDisplayObject | undefined;
    destroy: ((root: Pixi3DDisplayObject) => void) | undefined;
    pointerDown: ((event: Pointer3DEvent) => void) | undefined;
    pointerMove: ((event: Pointer3DEvent) => void) | undefined;
    pointerUp: ((event: Pointer3DEvent) => void) | undefined;
    pointerUpOutside: ((event: Pointer3DEvent) => void) | undefined;
    pointerCancel: ((event: Pointer3DEvent) => void) | undefined;
}

/** Optional entity-owned visibility value. */
export interface Pixi3DVisibleData {
    visible: boolean;
}

/** Durable exact entity identity emitted by a direct 3D root selection gesture. */
export interface Pixi3DSelectionRequestData {
    readonly target: EntityGID;
}

/** Direct-root selection channel. Consumers resolve the GID against their current World. */
export const Pixi3DSelectionRequest = event<Pixi3DSelectionRequestData>({
    name: 'Pixi3DSelectionRequest',
});

/** Explicit request to clear application-owned selection from the background target. */
export type Pixi3DSelectionClearRequestData = Readonly<Record<string, never>>;

export const Pixi3DSelectionClearRequest = event<Pixi3DSelectionClearRequestData>({
    name: 'Pixi3DSelectionClearRequest',
});

/** Optional tap policy and explicit interactive background target for 3D selection. */
export interface Pixi3DSelectionOptions {
    readonly gesture?: PointerSelectionPolicy;
    readonly backgroundTarget?: Pixi3DDisplayObject;
}

/** Releases only the view instance and leaves shared mesh resources intact. */
function defaultDestroy(root: Pixi3DDisplayObject): void {
    root.removeFromParent();
    root.destroy({
        children: true,
        texture: false,
        textureSource: false,
        geometry: false,
        material: false,
    });
}

/** Default 3D scene view reference, with cleanup on every ECS component deletion path. */
export const Pixi3DView = component<Pixi3DViewData>(
    () => {
        return createEmptyPixi3DView();
    },
    {
        name: 'Pixi3DView',
        clone: () => {
            return createEmptyPixi3DView();
        },
        onDelete(view) {
            const root = view.root;
            const handlers = [
                ['pointerdown', view.pointerDown],
                ['pointermove', view.pointerMove],
                ['pointerup', view.pointerUp],
                ['pointerupoutside', view.pointerUpOutside],
                ['pointercancel', view.pointerCancel],
            ] as const;

            view.root = undefined;
            const destroy = view.destroy ?? defaultDestroy;

            view.destroy = undefined;
            view.pointerDown = undefined;
            view.pointerMove = undefined;
            view.pointerUp = undefined;
            view.pointerUpOutside = undefined;
            view.pointerCancel = undefined;
            const errors: unknown[] = [];

            if (root) {
                for (const [eventName, handler] of handlers) {
                    if (!handler) {
                        continue;
                    }

                    try {
                        root.off(eventName, handler);
                    } catch (error) {
                        errors.push(error);
                    }
                }
            }

            if (root) {
                try {
                    destroy(root);
                } catch (error) {
                    errors.push(error);

                    try {
                        defaultDestroy(root);
                    } catch (fallbackError) {
                        errors.push(fallbackError);
                    }
                }
            }

            if (errors.length > 0) {
                throw new AggregateError(errors, 'Pixi3D view cleanup failed');
            }
        },
    },
);

function createEmptyPixi3DView(): Pixi3DViewData {
    return {
        root: undefined,
        destroy: undefined,
        pointerDown: undefined,
        pointerMove: undefined,
        pointerUp: undefined,
        pointerUpOutside: undefined,
        pointerCancel: undefined,
    };
}

/** Model descriptor used by the direct-root creation system. */
export const Pixi3DVisual = component<Pixi3DVisualData>(
    () => {
        return {
            create: () => {
                throw new Error('Pixi3DVisual.create must be provided.');
            },
        };
    },
    { name: 'Pixi3DVisual' },
);

/** Visibility override for a direct root or an owned batch slot. */
export const Pixi3DVisible = component<Pixi3DVisibleData>(
    () => {
        return { visible: true };
    },
    { name: 'Pixi3DVisible' },
);

/** Marks roots and batch slots that need their pose synchronized each render. */
export const Pixi3DDynamic = tag({ name: 'Pixi3DDynamic' });

/** One-shot synchronization marker for static poses or visibility changes. */
export const Pixi3DDirty = tag({ name: 'Pixi3DDirty' });

/** Maps logical XY to world XZ, using logical height as world Y. */
export function mapLogicalXYToWorldXZ(pose: Readonly<Pixi3DPose>): Pixi3DWorldPosition {
    return {
        x: pose.x,
        y: pose.height ?? 0,
        z: pose.y,
    };
}

/** Clamps the render alpha to the interval used by pose interpolation. */
export function clampPixi3DAlpha(alpha: number): number {
    if (!Number.isFinite(alpha)) {
        return 0;
    }

    return Math.max(0, Math.min(1, alpha));
}

/** Returns the shortest signed angular delta from `from` to `to` in radians. */
export function shortestYawDelta(from: number, to: number): number {
    const turn = Math.PI * 2;

    return ((((to - from + Math.PI) % turn) + turn) % turn) - Math.PI;
}

/** Converts a logical XY heading to PixiJS world yaw for models facing local +X. */
export function planarAngleToYaw(logicalAngleRadians: number): number {
    return -logicalAngleRadians;
}

function interpolateNumber(
    previous: number | undefined,
    current: number,
    alpha: number,
): number {
    return previous === undefined ? current : previous + (current - previous) * alpha;
}

function interpolateYaw(
    previous: number | undefined,
    current: number,
    alpha: number,
): number {
    if (previous === undefined) {
        return current;
    }

    return previous + shortestYawDelta(previous, current) * alpha;
}

function scaleAsVector(scale: number | Pixi3DScale | undefined): Pixi3DScale | undefined {
    if (scale === undefined) {
        return undefined;
    }

    if (typeof scale === 'number') {
        return { x: scale, y: scale, z: scale };
    }

    return scale;
}

/** Interpolates pose coordinates and shortest-path yaw at a render alpha. */
export function interpolatePixi3DPose(
    previous: Readonly<Pixi3DPose> | undefined,
    current: Readonly<Pixi3DPose>,
    alpha: number,
): Pixi3DPose {
    const t = clampPixi3DAlpha(alpha);
    const previousScale = scaleAsVector(previous?.scale);
    const currentScale = scaleAsVector(current.scale);
    const scale = currentScale
        ? {
              x: interpolateNumber(previousScale?.x, currentScale.x, t),
              y: interpolateNumber(previousScale?.y, currentScale.y, t),
              z: interpolateNumber(previousScale?.z, currentScale.z, t),
          }
        : undefined;

    return {
        x: interpolateNumber(previous?.x, current.x, t),
        y: interpolateNumber(previous?.y, current.y, t),
        height: interpolateNumber(previous?.height, current.height ?? 0, t),
        yaw: interpolateYaw(previous?.yaw, current.yaw ?? 0, t),
        pitch: interpolateNumber(previous?.pitch, current.pitch ?? 0, t),
        roll: interpolateNumber(previous?.roll, current.roll ?? 0, t),
        ...(current.quaternion
            ? {
                  quaternion: interpolateQuaternion(
                      previous?.quaternion,
                      current.quaternion,
                      t,
                  ),
              }
            : {}),
        ...(scale ? { scale } : {}),
    };
}

function interpolateQuaternion(
    previous: Pixi3DQuaternion | undefined,
    current: Pixi3DQuaternion,
    alpha: number,
): Pixi3DQuaternion {
    if (!previous) {
        return current;
    }

    let dot =
        previous.x * current.x +
        previous.y * current.y +
        previous.z * current.z +
        previous.w * current.w;
    const sign = dot < 0 ? -1 : 1;

    dot = Math.abs(dot);

    let fromScale: number;
    let toScale: number;

    if (dot > 0.9995) {
        fromScale = 1 - alpha;
        toScale = alpha * sign;
    } else {
        const theta = Math.acos(Math.max(-1, Math.min(1, dot)));
        const inverseSine = 1 / Math.sin(theta);

        fromScale = Math.sin((1 - alpha) * theta) * inverseSine;
        toScale = Math.sin(alpha * theta) * inverseSine * sign;
    }

    const result = {
        x: previous.x * fromScale + current.x * toScale,
        y: previous.y * fromScale + current.y * toScale,
        z: previous.z * fromScale + current.z * toScale,
        w: previous.w * fromScale + current.w * toScale,
    };
    const length = Math.hypot(result.x, result.y, result.z, result.w) || 1;

    return {
        x: result.x / length,
        y: result.y / length,
        z: result.z / length,
        w: result.w / length,
    };
}

/** Reads application-owned logical pose components for one entity. */
export type Pixi3DReadPose = (entity: Entity) => Pixi3DPose | undefined;

/** Converts a logical pose to a world position, normally through mapLogicalXYToWorldXZ. */
export type Pixi3DMapPose = (pose: Readonly<Pixi3DPose>) => Pixi3DWorldPosition;

/** Feature options for direct 3D roots. */
interface Pixi3DFeatureBaseOptions {
    readonly parent: Container3D;
    /** View used by optional scene diagnostics and camera projection. */
    readonly view?: View3D;
    readonly renderer?: Renderer;
    /** Application-owned camera controller for explicit diagnostic focus. */
    readonly focusBounds?: (bounds: Pixi3DBounds) => void;
    /** Enables selection requests for direct roots and the optional background target. Defaults to true. */
    readonly picking?: boolean;
    /** Pointer gesture policy and optional scene-owned background target. */
    readonly selection?: Pixi3DSelectionOptions;
    readonly phase?: 'update' | 'render';
    readonly order?: number;
}

/** Typed descriptor bindings or an explicitly selected custom reader mode. */
export type Pixi3DFeatureOptions<
    TPosition extends Pixi3DPosition = Pixi3DPosition,
    TRotation extends Pixi3DEulerRotation | Pixi3DQuaternion = Pixi3DEulerRotation,
    TScale extends Pixi3DScaleComponent = Pixi3DScaleComponent,
> = Pixi3DFeatureBaseOptions &
    (
        | {
              readonly position: ComponentDef<TPosition>;
              readonly plane?: never;
              readonly rotation?: ComponentDef<TRotation>;
              readonly scale?: ComponentDef<TScale>;
              readonly previousPosition?: ComponentDef<TPosition>;
              readonly previousRotation?: ComponentDef<TRotation>;
              readonly previousScale?: ComponentDef<TScale>;
              readonly previousHeight?: never;
              readonly readPose?: never;
          }
        | {
              readonly position: ComponentDef<Pixi3DPlanarPosition>;
              readonly plane: 'xz';
              readonly rotation?: ComponentDef<Pixi3DPlanarRotation>;
              readonly scale?: ComponentDef<TScale>;
              readonly height?: ComponentDef<{ readonly height: number }>;
              readonly previousHeight?: ComponentDef<{ readonly height: number }>;
              readonly previousPosition?: ComponentDef<Pixi3DPlanarPosition>;
              readonly previousRotation?: ComponentDef<Pixi3DPlanarRotation>;
              readonly previousScale?: ComponentDef<TScale>;
              readonly readPose?: never;
          }
        | {
              readonly position?: never;
              readonly plane?: never;
              readonly rotation?: never;
              readonly scale?: never;
              readonly previousPosition?: never;
              readonly previousRotation?: never;
              readonly previousScale?: never;
              readonly height?: never;
              readonly readPose: Pixi3DReadPose;
              readonly readPreviousPose?: Pixi3DReadPose;
              readonly getAlpha: () => number;
              readonly mapPose: Pixi3DMapPose;
          }
    );

type Pixi3DCustomFeatureOptions = Pixi3DFeatureBaseOptions & {
    readonly position?: never;
    readonly plane?: never;
    readonly rotation?: never;
    readonly scale?: never;
    readonly previousPosition?: never;
    readonly previousRotation?: never;
    readonly previousScale?: never;
    readonly height?: never;
    readonly previousHeight?: never;
    readonly readPose: Pixi3DReadPose;
    readonly readPreviousPose?: Pixi3DReadPose;
    readonly getAlpha: () => number;
    readonly mapPose: Pixi3DMapPose;
};

/** Creates entity roots and parent-attaches them once. */
export function createPixi3DCreateSystem(
    parent: Container3D,
    picking = true,
    selection: Pixi3DSelectionOptions = {},
): SystemFunction {
    return (_dt, world) => {
        world.query(all(Pixi3DVisual))
            .forEach((entity) => {
                if (entity.tryGet(Pixi3DView)?.root) {
                    return;
                }

                const descriptor = entity.ref(Pixi3DVisual);
                const tracked: Array<{
                    root: Pixi3DDisplayObject;
                    destroy?: (root: Pixi3DDisplayObject) => void;
                }> = [];
                const scope: Pixi3DCreationScope = {
                    track(root, destroy) {
                        tracked.push({ root, ...(destroy ? { destroy } : {}) });
                    },
                };
                let root: Pixi3DDisplayObject | undefined;
                let ownedRoot = false;
                let pointerDown: ((event: Pointer3DEvent) => void) | undefined;
                let pointerMove: ((event: Pointer3DEvent) => void) | undefined;
                let pointerUp: ((event: Pointer3DEvent) => void) | undefined;
                let pointerUpOutside: ((event: Pointer3DEvent) => void) | undefined;
                let pointerCancel: ((event: Pointer3DEvent) => void) | undefined;

                try {
                    root = descriptor.create(entity, scope);

                    if (root.parent) {
                        throw new Error(
                            'Pixi3DVisual factory must return an unattached root.',
                        );
                    }

                    ownedRoot = true;

                    if (picking) {
                        root.eventMode = 'static';
                    }

                    parent.addChild(root);
                    const gesture = selection.gesture ?? { mode: 'pointerdown' as const };
                    const sendSelection = (): void => {
                        world.sendEvent(Pixi3DSelectionRequest, { target: entity.gid });
                    };

                    if (picking && gesture.mode === 'pointerdown') {
                        pointerDown = sendSelection;
                    } else if (picking && gesture.mode === 'tap') {
                        const tracker = createPointerSelectionGesture(
                            gesture.movementThresholdPx ?? 5,
                        );

                        pointerDown = (event) => {
                            tracker.pointerDown(readPointerSelectionSample(event));
                        };
                        pointerMove = (event) => {
                            tracker.pointerMove(readPointerSelectionSample(event));
                        };
                        pointerUp = (event) => {
                            if (tracker.pointerUp(readPointerSelectionSample(event))) {
                                sendSelection();
                            }
                        };
                        pointerUpOutside = (event) => {
                            tracker.pointerCancel(event.pointerId);
                        };
                        pointerCancel = (event) => {
                            tracker.pointerCancel(event.pointerId);
                        };
                    }

                    if (pointerDown) {
                        root.on('pointerdown', pointerDown);
                    }

                    if (pointerMove) {
                        root.on('pointermove', pointerMove);
                    }

                    if (pointerUp) {
                        root.on('pointerup', pointerUp);
                    }

                    if (pointerUpOutside) {
                        root.on('pointerupoutside', pointerUpOutside);
                    }

                    if (pointerCancel) {
                        root.on('pointercancel', pointerCancel);
                    }

                    setPixi3DView(entity, root, descriptor.destroy, pointerDown, {
                        pointerMove,
                        pointerUp,
                        pointerUpOutside,
                        pointerCancel,
                    });

                    if (!entity.has(Pixi3DDirty)) {
                        entity.setTag(Pixi3DDirty);
                    }
                } catch (error) {
                    if (root && ownedRoot) {
                        for (const [eventName, handler] of [
                            ['pointerdown', pointerDown],
                            ['pointermove', pointerMove],
                            ['pointerup', pointerUp],
                            ['pointerupoutside', pointerUpOutside],
                            ['pointercancel', pointerCancel],
                        ] as const) {
                            if (!handler) {
                                continue;
                            }

                            try {
                                root.off(eventName, handler);
                            } catch {
                                // Preserve the creation error while still attempting root cleanup.
                            }
                        }

                        try {
                            (descriptor.destroy ?? defaultDestroy)(root);
                        } catch {
                            try {
                                defaultDestroy(root);
                            } catch {
                                root.removeFromParent();
                            }
                        }
                    } else if (!root) {
                        const uniqueRoots = tracked.filter((entry, index) => {
                            return (
                                tracked.findIndex((candidate) => {
                                    return candidate.root === entry.root;
                                }) === index
                            );
                        });
                        const topRoots = uniqueRoots.filter((entry) => {
                            return !uniqueRoots.some((candidate) => {
                                let current = entry.root.parent;

                                while (current) {
                                    if (current === candidate.root) {
                                        return candidate !== entry;
                                    }

                                    current = current.parent;
                                }

                                return false;
                            });
                        });

                        for (let index = topRoots.length - 1; index >= 0; index--) {
                            const entry = topRoots[index];

                            if (!entry) {
                                continue;
                            }

                            try {
                                (entry.destroy ?? defaultDestroy)(entry.root);
                            } catch {
                                try {
                                    defaultDestroy(entry.root);
                                } catch {
                                    entry.root.removeFromParent();
                                }
                            }
                        }
                    }

                    throw error;
                }
            });
    };
}

/** Registers one explicit background target without changing its hit area or event mode. */
function createPixi3DBackgroundSelectionSystem(
    target: Pixi3DDisplayObject,
    picking: boolean,
    selection: Pixi3DSelectionOptions,
): CallOnceSystem {
    let pointerDown: ((event: Pointer3DEvent) => void) | undefined;
    let pointerMove: ((event: Pointer3DEvent) => void) | undefined;
    let pointerUp: ((event: Pointer3DEvent) => void) | undefined;
    let pointerUpOutside: ((event: Pointer3DEvent) => void) | undefined;
    let pointerCancel: ((event: Pointer3DEvent) => void) | undefined;

    return {
        init(world): void {
            if (!picking) {
                return;
            }

            const gesture = selection.gesture ?? { mode: 'pointerdown' as const };
            const sendClear = (): void => {
                world.sendEvent(Pixi3DSelectionClearRequest, {});
            };

            if (gesture.mode === 'pointerdown') {
                pointerDown = (event) => {
                    if (event.target3D === target) {
                        sendClear();
                    }
                };
            } else {
                const tracker = createPointerSelectionGesture(
                    gesture.movementThresholdPx ?? 5,
                );

                pointerDown = (event) => {
                    if (event.target3D === target) {
                        tracker.pointerDown(readPointerSelectionSample(event));
                    }
                };
                pointerMove = (event) => {
                    tracker.pointerMove(readPointerSelectionSample(event));
                };
                pointerUp = (event) => {
                    if (
                        event.target3D === target &&
                        tracker.pointerUp(readPointerSelectionSample(event))
                    ) {
                        sendClear();
                    } else {
                        tracker.pointerCancel(event.pointerId);
                    }
                };
                pointerUpOutside = (event) => {
                    tracker.pointerCancel(event.pointerId);
                };
                pointerCancel = (event) => {
                    tracker.pointerCancel(event.pointerId);
                };
            }

            target.on('pointerdown', pointerDown);

            if (pointerMove) {
                target.on('pointermove', pointerMove);
                target.on('pointerup', pointerUp!);
                target.on('pointerupoutside', pointerUpOutside!);
                target.on('pointercancel', pointerCancel!);
            }
        },
        destroy(): void {
            if (pointerDown) {
                target.off('pointerdown', pointerDown);
            }

            if (pointerMove) {
                target.off('pointermove', pointerMove);
            }

            if (pointerUp) {
                target.off('pointerup', pointerUp);
            }

            if (pointerUpOutside) {
                target.off('pointerupoutside', pointerUpOutside);
            }

            if (pointerCancel) {
                target.off('pointercancel', pointerCancel);
            }

            pointerDown = undefined;
            pointerMove = undefined;
            pointerUp = undefined;
            pointerUpOutside = undefined;
            pointerCancel = undefined;
        },
    };
}

function readPointerSelectionSample(event: Pointer3DEvent): PointerSelectionSample {
    return {
        pointerId: event.pointerId,
        x: event.global.x,
        y: event.global.y,
    };
}

function validatePixi3DSelectionOptions(
    selection: Pixi3DSelectionOptions | undefined,
): void {
    const gesture = selection?.gesture;

    if (gesture?.mode === 'tap') {
        const threshold = gesture.movementThresholdPx ?? 5;

        if (!Number.isFinite(threshold) || threshold < 0) {
            throw new RangeError(
                'Pointer movement threshold must be a finite non-negative number.',
            );
        }
    }
}

function applyPose(
    root: Pixi3DDisplayObject,
    pose: Readonly<Pixi3DPose>,
    mapPose: Pixi3DMapPose,
): void {
    const position = mapPose(pose);

    root.position.set(position.x, position.y, position.z);

    if (pose.quaternion) {
        root.quaternion.copyFrom(pose.quaternion);
    } else {
        root.rotation.set(pose.pitch ?? 0, pose.yaw ?? 0, pose.roll ?? 0);
    }

    if (pose.scale !== undefined) {
        const scale = scaleAsVector(pose.scale);

        if (scale) {
            root.scale.set(scale.x, scale.y, scale.z);
        }
    }
}

/** Synchronizes moving roots every frame and static roots only after a dirty marker. */
export function createPixi3DSyncSystem(
    readPose: Pixi3DReadPose,
    readPreviousPose: Pixi3DReadPose | undefined,
    getAlpha: () => number,
    mapPose: Pixi3DMapPose,
): SystemFunction {
    const syncEntity = (entity: Entity): void => {
        const dirty = entity.has(Pixi3DDirty);

        {
            const view = entity.ref(Pixi3DView);
            const root = view.root;

            if (!root) {
                if (dirty) {
                    entity.delete(Pixi3DDirty);
                }

                return;
            }

            const current = readPose(entity);
            const previous = readPreviousPose?.(entity);

            if (current) {
                applyPose(
                    root,
                    interpolatePixi3DPose(previous, current, getAlpha()),
                    mapPose,
                );
                root.visible = entity.has(Pixi3DVisible)
                    ? entity.ref(Pixi3DVisible).visible
                    : true;
            } else {
                root.visible = false;
            }

            if (dirty) {
                entity.delete(Pixi3DDirty);
            }
        }
    };

    return (_dt, world) => {
        world.query(all(Pixi3DView, Pixi3DDynamic))
            .forEach(syncEntity);
        world
            .query(all(Pixi3DView, Pixi3DDirty), none(Pixi3DDynamic))
            .forEach(syncEntity);
    };
}

/** Creates a per-world 3D feature. Transform components remain owned by the application. */
export function createPixi3DFeature<
    TPosition extends Pixi3DPosition,
    TRotation extends Pixi3DEulerRotation | Pixi3DQuaternion = Pixi3DEulerRotation,
    TScale extends Pixi3DScaleComponent = Pixi3DScaleComponent,
>(
    options: Pixi3DFeatureBaseOptions & {
        readonly position: ComponentDef<TPosition>;
        readonly plane?: never;
        readonly rotation?: ComponentDef<TRotation>;
        readonly scale?: ComponentDef<TScale>;
        readonly previousPosition?: ComponentDef<TPosition>;
        readonly previousRotation?: ComponentDef<TRotation>;
        readonly previousScale?: ComponentDef<TScale>;
        readonly readPose?: never;
    },
): ReturnType<typeof createFeature>;
export function createPixi3DFeature<
    TPosition extends Pixi3DPlanarPosition,
    TRotation extends Pixi3DPlanarRotation = Pixi3DPlanarRotation,
    TScale extends Pixi3DScaleComponent = Pixi3DScaleComponent,
>(
    options: Pixi3DFeatureBaseOptions & {
        readonly position: ComponentDef<TPosition>;
        readonly plane: 'xz';
        readonly rotation?: ComponentDef<TRotation>;
        readonly scale?: ComponentDef<TScale>;
        readonly height?: ComponentDef<{ readonly height: number }>;
        readonly previousHeight?: ComponentDef<{ readonly height: number }>;
        readonly previousPosition?: ComponentDef<TPosition>;
        readonly previousRotation?: ComponentDef<TRotation>;
        readonly previousScale?: ComponentDef<TScale>;
        readonly readPose?: never;
    },
): ReturnType<typeof createFeature>;
export function createPixi3DFeature(
    options: Pixi3DCustomFeatureOptions,
): ReturnType<typeof createFeature>;
export function createPixi3DFeature(options: Pixi3DFeatureOptions<any, any, any>) {
    let alpha = 1;
    const boundOptions = 'position' in options && options.position ? options : undefined;
    const customOptions =
        'readPose' in options ? (options as Pixi3DCustomFeatureOptions) : undefined;
    const readPose = boundOptions
        ? (entity: Entity) => {
              return readBoundPixi3DPose(entity, boundOptions);
          }
        : customOptions?.readPose;
    const readPreviousPose = boundOptions
        ? (entity: Entity) => {
              return readPreviousBoundPixi3DPose(entity, boundOptions);
          }
        : customOptions?.readPreviousPose;
    const getAlpha = boundOptions
        ? () => {
              return alpha;
          }
        : customOptions?.getAlpha;
    const mapPose = boundOptions ? mapLogicalXYToWorldXZ : customOptions?.mapPose;

    if (!readPose || !getAlpha || !mapPose) {
        throw new Error(
            'Pixi3D feature requires typed bindings or the complete custom reader mode.',
        );
    }

    validatePixi3DSelectionOptions(options.selection);

    return createFeature({
        registerServices(world) {
            const context: Pixi3DRenderContext = {
                kind: 'pixi-3d',
                createInspectionHighlight: () => {
                    return createPixi3DInspectionHighlight(options.parent);
                },
                parent: options.parent,
                readPose,
                getAlpha,
                mapPose,
                active: true,
                ...(options.focusBounds ? { focusBounds: options.focusBounds } : {}),
                viewFor: (entity) => {
                    return entity.tryGet(Pixi3DView)?.root;
                },
                eachView: (world, visit) => {
                    world.query(all(Pixi3DView))
                        .forEach((entity) => {
                            const root = entity.tryGet(Pixi3DView)?.root;

                            if (root) {
                                visit(entity, root);
                            }
                        });
                },
                eachSlot: (world, visit) => {
                    world.query(all(Pixi3DBatchSlot))
                        .forEach((entity) => {
                            const slot = entity.tryGet(Pixi3DBatchSlot);

                            if (
                                slot?.lease &&
                                slot.owner &&
                                slot.lease.isCurrent(slot.owner)
                            ) {
                                visit(entity, slot.lease);
                            }
                        });
                },
                ...(readPreviousPose ? { readPreviousPose } : {}),
                ...(options.view ? { view: options.view } : {}),
                ...(options.renderer ? { renderer: options.renderer } : {}),
            };
            const contexts = world.tryGetResource(Pixi3DRenderContexts);

            if (contexts) {
                contexts.push(context);
            } else {
                world.setResource(
                    Pixi3DRenderContexts,
                    createPixi3DRenderContextList([context]),
                );
            }
        },
        registerTypes(world) {
            world.types
                .component(Pixi3DVisual)
                .component(Pixi3DView)
                .component(Pixi3DVisible)
                .component(Pixi3DBatchSlot)
                .tag(Pixi3DDynamic)
                .tag(Pixi3DDirty)
                .event(Pixi3DSelectionRequest);
            world.types.event(Pixi3DSelectionClearRequest);

            if (boundOptions) {
                registerPixi3DBindings(world, boundOptions);
            }
        },
        registerSystems(world) {
            const phase = options.phase ?? 'render';
            const add =
                phase === 'render'
                    ? world.systems.addRender.bind(world.systems)
                    : world.systems.addUpdate.bind(world.systems);

            add(
                createPixi3DCreateSystem(
                    options.parent,
                    options.picking ?? true,
                    options.selection,
                ),
                options.order,
            );

            if (options.selection?.backgroundTarget) {
                world.systems.addCallOnce(
                    createPixi3DBackgroundSelectionSystem(
                        options.selection.backgroundTarget,
                        options.picking ?? true,
                        options.selection,
                    ),
                );
            }

            const direct = createPixi3DSyncSystem(
                readPose,
                readPreviousPose,
                getAlpha,
                mapPose,
            );
            const batch = createPixi3DBatchSyncSystem(
                readPose,
                readPreviousPose,
                getAlpha,
                mapPose,
            );

            if (boundOptions) {
                add((dt, ecs) => {
                    alpha = phase === 'render' ? clampPixi3DAlpha(dt) : 1;
                    direct(dt, ecs);
                }, options.order);
                add((dt, ecs) => {
                    alpha = phase === 'render' ? clampPixi3DAlpha(dt) : 1;
                    batch(dt, ecs);
                }, options.order);
            } else {
                add(direct, options.order);
                add(batch, options.order);
            }
        },
    });
}

type Pixi3DBoundFeatureOptions = Pixi3DFeatureBaseOptions &
    (
        | {
              readonly position: ComponentDef<Pixi3DPosition>;
              readonly plane?: never;
              readonly rotation?: ComponentDef<Pixi3DEulerRotation | Pixi3DQuaternion>;
              readonly scale?: ComponentDef<Pixi3DScaleComponent>;
              readonly previousPosition?: ComponentDef<Pixi3DPosition>;
              readonly previousRotation?: ComponentDef<
                  Pixi3DEulerRotation | Pixi3DQuaternion
              >;
              readonly previousScale?: ComponentDef<Pixi3DScaleComponent>;
              readonly previousHeight?: never;
              readonly readPose?: never;
          }
        | {
              readonly position: ComponentDef<Pixi3DPlanarPosition>;
              readonly plane: 'xz';
              readonly rotation?: ComponentDef<Pixi3DPlanarRotation>;
              readonly scale?: ComponentDef<Pixi3DScaleComponent>;
              readonly height?: ComponentDef<{ readonly height: number }>;
              readonly previousHeight?: ComponentDef<{ readonly height: number }>;
              readonly previousPosition?: ComponentDef<Pixi3DPlanarPosition>;
              readonly previousRotation?: ComponentDef<Pixi3DPlanarRotation>;
              readonly previousScale?: ComponentDef<Pixi3DScaleComponent>;
              readonly readPose?: never;
          }
    );

function registerPixi3DBindings(
    world: import('@forge-ecs/core').World,
    options: Pixi3DBoundFeatureOptions,
): void {
    world.types.component(options.position as unknown as ComponentDef<object>);

    for (const component of [
        options.rotation,
        options.scale,
        options.previousPosition,
        options.previousRotation,
        options.previousScale,
        'plane' in options ? options.previousHeight : undefined,
    ]) {
        if (component) {
            world.types.component(component as unknown as ComponentDef<object>);
        }
    }

    if ('plane' in options && options.plane === 'xz' && options.height) {
        world.types.component(options.height);
    }
}

function readPreviousBoundPixi3DPose(
    entity: Entity,
    options: Pixi3DBoundFeatureOptions,
): Pixi3DPose | undefined {
    return readBoundPixi3DPose(entity, options, true);
}

function readBoundPixi3DPose(
    entity: Entity,
    options: Pixi3DBoundFeatureOptions,
    previous = false,
): Pixi3DPose | undefined {
    const positionComponent = previous ? options.previousPosition : options.position;
    const position = positionComponent
        ? (entity.tryGet(positionComponent as unknown as ComponentDef<object>) as
              { readonly x: number; readonly y: number; readonly z?: number } | undefined)
        : undefined;

    if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y)) {
        return undefined;
    }

    const planar = 'plane' in options && options.plane === 'xz';
    const rotationComponent = previous ? options.previousRotation : options.rotation;
    const rotation = rotationComponent
        ? (entity.tryGet(rotationComponent as unknown as ComponentDef<object>) as
              Record<string, number> | undefined)
        : undefined;
    const scaleComponent = previous ? options.previousScale : options.scale;
    const scale = scaleComponent
        ? (entity.tryGet(scaleComponent as unknown as ComponentDef<object>) as
              { readonly x: number; readonly y: number; readonly z: number } | undefined)
        : undefined;
    const heightComponent = planar
        ? previous
            ? options.previousHeight
            : options.height
        : undefined;
    const height = heightComponent ? entity.tryGet(heightComponent)?.height : undefined;

    if (
        scale &&
        (!Number.isFinite(scale.x) ||
            !Number.isFinite(scale.y) ||
            !Number.isFinite(scale.z))
    ) {
        return undefined;
    }

    const pose: Pixi3DPose = {
        x: position.x,
        y: planar ? position.y : (position as Pixi3DPosition).z,
        height: planar ? (height ?? 0) : position.y,
        ...(scale ? { scale: { x: scale.x, y: scale.y, z: scale.z } } : {}),
    };

    if (rotation && planar && 'angle' in rotation && Number.isFinite(rotation.angle)) {
        return { ...pose, yaw: planarAngleToYaw(rotation.angle) };
    }

    if (rotation && 'w' in rotation) {
        const q = rotation as unknown as Pixi3DQuaternion;

        if ([q.x, q.y, q.z, q.w].every(Number.isFinite)) {
            const length = Math.hypot(q.x, q.y, q.z, q.w);

            if (length > 1e-8) {
                return {
                    ...pose,
                    quaternion: {
                        x: q.x / length,
                        y: q.y / length,
                        z: q.z / length,
                        w: q.w / length,
                    },
                };
            }
        }

        return undefined;
    }

    if (rotation && 'x' in rotation && 'y' in rotation && 'z' in rotation) {
        if (![rotation.x, rotation.y, rotation.z].every(Number.isFinite)) {
            return undefined;
        }

        return {
            ...pose,
            pitch: rotation['x'],
            yaw: rotation['y'],
            roll: rotation['z'],
        };
    }

    return pose;
}

/** Marks a static entity's 3D pose or visibility for one render synchronization. */
export function markPixi3DDirty(entity: Entity): Entity {
    if (!entity.has(Pixi3DDirty)) {
        entity.setTag(Pixi3DDirty);
    }

    return entity;
}

/** Sets per-entity visibility and marks static views for synchronization. */
export function setPixi3DVisible(entity: Entity, visible: boolean): Entity {
    if (entity.has(Pixi3DVisible)) {
        entity.ref(Pixi3DVisible).visible = visible;
    } else {
        entity.set(Pixi3DVisible, { visible });
    }

    markPixi3DDirty(entity);

    return entity;
}

/** Installs a factory descriptor on an entity without retaining roots outside ECS. */
export function setPixi3DVisual(
    entity: Entity,
    create: Pixi3DVisualData['create'],
    destroy?: Pixi3DVisualData['destroy'],
): Entity {
    entity.set(Pixi3DVisual, { create, ...(destroy ? { destroy } : {}) });

    return entity;
}

/** Installs a live root without ever shallow-copying a runtime scene reference. */
export function setPixi3DView(
    entity: Entity,
    root: Pixi3DDisplayObject,
    destroy?: Pixi3DViewData['destroy'],
    pointerDown?: Pixi3DViewData['pointerDown'],
    pointerHandlers: Pick<
        Pixi3DViewData,
        'pointerMove' | 'pointerUp' | 'pointerUpOutside' | 'pointerCancel'
    > = {
        pointerMove: undefined,
        pointerUp: undefined,
        pointerUpOutside: undefined,
        pointerCancel: undefined,
    },
): Entity {
    const current = entity.tryGet(Pixi3DView);

    if (current?.root === root) {
        current.destroy = destroy ?? undefined;
        current.pointerDown = pointerDown ?? undefined;
        Object.assign(current, pointerHandlers);

        return entity;
    }

    entity.set(Pixi3DView, {
        ...createEmptyPixi3DView(),
    });
    const view = entity.ref(Pixi3DView);

    view.root = root;
    view.destroy = destroy ?? undefined;
    view.pointerDown = pointerDown ?? undefined;
    Object.assign(view, pointerHandlers);

    return entity;
}

/** Shared batch-slot lease with stale-generation checks on every operation. */
export interface Pixi3DBatchSlotLease {
    readonly batch: BatchedMesh3D;
    readonly index: number;
    readonly generation: symbol;
    bindOwner(owner: EntityGID): boolean;
    unbindOwner(owner: EntityGID): boolean;
    isCurrent(owner?: EntityGID): boolean;
    /** Controlled geometry writer for exact inspection of a leased slot. */
    setGeometry(geometry: Geometry3D, owner?: EntityGID): boolean;
    /** Copies the actual batch-local matrix; geometry is known only after setGeometry. */
    readSnapshot(
        owner?: EntityGID,
    ):
        | { geometry: Geometry3D | undefined; matrix: Matrix4; visible: boolean }
        | undefined;
    setMatrix(matrix: Matrix4, owner?: EntityGID): boolean;
    setVisible(visible: boolean, owner?: EntityGID): boolean;
    release(owner?: EntityGID): boolean;
}

/** Batch slot component owns only its current lease and hides that slot on deletion. */
export interface Pixi3DBatchSlotData {
    lease: Pixi3DBatchSlotLease | undefined;
    owner: EntityGID | undefined;
}

/** Direct typed batch-slot ownership component. */
export const Pixi3DBatchSlot = component<Pixi3DBatchSlotData>(
    () => {
        return { lease: undefined, owner: undefined };
    },
    {
        name: 'Pixi3DBatchSlot',
        clone: () => {
            return { lease: undefined, owner: undefined };
        },
        onDelete(slot) {
            const lease = slot.lease;
            const owner = slot.owner;

            slot.lease = undefined;
            slot.owner = undefined;
            lease?.release(owner);
        },
    },
);

const batchSlotPoolKey: unique symbol = Symbol('forge-ecs.pixi-3d.batch-slot-pool');

type BatchWithPool = BatchedMesh3D & {
    [batchSlotPoolKey]?: Pixi3DBatchSlotPool;
};

/** A batch-owned pool that allocates slots without storing an entity-to-slot map. */
export interface Pixi3DBatchSlotPool {
    allocate(): Pixi3DBatchSlotLease | undefined;
    dispose(): void;
}

function sameEntityIdentity(left: EntityGID, right: EntityGID): boolean {
    return (
        left.world === right.world &&
        left.epoch === right.epoch &&
        left.id === right.id &&
        left.generation === right.generation
    );
}

/** Creates one guarded slot allocator per BatchedMesh3D batch. */
export function createPixi3DBatchSlotPool(batch: BatchedMesh3D): Pixi3DBatchSlotPool {
    const batchWithPool = batch as BatchWithPool;

    if (batchWithPool[batchSlotPoolKey]) {
        throw new Error('A slot pool already owns this BatchedMesh3D.');
    }

    const generations: Array<symbol | undefined> = new Array(batch.size)
        .fill(undefined);
    let cursor = 0;
    let disposed = false;

    const ownsSlot = (index: number, generation: symbol): boolean => {
        return !disposed && generations[index] === generation;
    };
    const isCurrent = (
        index: number,
        generation: symbol,
        currentOwner: EntityGID | undefined,
        requestedOwner: EntityGID | undefined,
    ): boolean => {
        if (!ownsSlot(index, generation) || batch.destroyed) {
            return false;
        }

        if (currentOwner) {
            return (
                requestedOwner !== undefined &&
                sameEntityIdentity(currentOwner, requestedOwner)
            );
        }

        return requestedOwner === undefined;
    };

    const pool: Pixi3DBatchSlotPool = {
        allocate() {
            if (disposed || batch.destroyed) {
                return undefined;
            }

            for (let offset = 0; offset < generations.length; offset++) {
                const index = (cursor + offset) % generations.length;

                if (generations[index] !== undefined) {
                    continue;
                }

                const generation = Symbol('pixi3d.batch-slot');
                let owner: EntityGID | undefined;
                let geometry: Geometry3D | undefined;

                batch.setVisibleAt(index, false);
                generations[index] = generation;
                cursor = (index + 1) % generations.length;

                return {
                    batch,
                    index,
                    generation,
                    bindOwner(nextOwner) {
                        if (!ownsSlot(index, generation) || batch.destroyed) {
                            return false;
                        }

                        if (owner) {
                            return sameEntityIdentity(owner, nextOwner);
                        }

                        owner = nextOwner;

                        return true;
                    },
                    unbindOwner(previousOwner) {
                        if (
                            !ownsSlot(index, generation) ||
                            !owner ||
                            !sameEntityIdentity(owner, previousOwner)
                        ) {
                            return false;
                        }

                        owner = undefined;

                        return true;
                    },
                    isCurrent(requestedOwner) {
                        return isCurrent(index, generation, owner, requestedOwner);
                    },
                    setGeometry(next, requestedOwner) {
                        if (!isCurrent(index, generation, owner, requestedOwner)) {
                            return false;
                        }

                        batch.setGeometryAt(index, next);
                        geometry = next;

                        return true;
                    },
                    readSnapshot(requestedOwner) {
                        if (
                            !isCurrent(index, generation, owner, requestedOwner ?? owner)
                        ) {
                            return undefined;
                        }

                        const matrices = batch.matrices;

                        return {
                            geometry,
                            matrix: new Matrix4()
                                .fromArray(
                                    matrices.data,
                                    matrices.offset + index * matrices.stride,
                                ),
                            visible: batch.getVisibleAt(index),
                        };
                    },
                    setMatrix(matrix, requestedOwner) {
                        if (!isCurrent(index, generation, owner, requestedOwner)) {
                            return false;
                        }

                        batch.setMatrixAt(index, matrix);

                        return true;
                    },
                    setVisible(visible, requestedOwner) {
                        if (!isCurrent(index, generation, owner, requestedOwner)) {
                            return false;
                        }

                        batch.setVisibleAt(index, visible);

                        return true;
                    },
                    release(requestedOwner) {
                        if (!ownsSlot(index, generation)) {
                            return false;
                        }

                        if (owner) {
                            if (
                                !requestedOwner ||
                                !sameEntityIdentity(owner, requestedOwner)
                            ) {
                                return false;
                            }
                        } else if (requestedOwner) {
                            return false;
                        }

                        generations[index] = undefined;
                        owner = undefined;

                        if (!batch.destroyed) {
                            batch.setVisibleAt(index, false);
                        }

                        return true;
                    },
                };
            }

            return undefined;
        },
        dispose() {
            if (disposed) {
                return;
            }

            disposed = true;

            if (!batch.destroyed) {
                const errors: unknown[] = [];

                for (let index = 0; index < generations.length; index++) {
                    if (generations[index] !== undefined) {
                        try {
                            batch.setVisibleAt(index, false);
                        } catch (error) {
                            errors.push(error);
                        }
                    }
                }

                generations.fill(undefined);

                if (batchWithPool[batchSlotPoolKey] === pool) {
                    Reflect.deleteProperty(batchWithPool, batchSlotPoolKey);
                }

                if (errors.length > 0) {
                    throw new AggregateError(
                        errors,
                        'Pixi3D batch slot pool disposal failed',
                    );
                }
            }

            generations.fill(undefined);

            if (batchWithPool[batchSlotPoolKey] === pool) {
                Reflect.deleteProperty(batchWithPool, batchSlotPoolKey);
            }
        },
    };

    Object.defineProperty(batchWithPool, batchSlotPoolKey, {
        configurable: true,
        enumerable: false,
        value: pool,
        writable: false,
    });

    return pool;
}

/** Sets a batch slot lease on an entity and marks its matrix for the next render pass. */
export function setPixi3DBatchSlot(entity: Entity, lease: Pixi3DBatchSlotLease): Entity {
    const owner = entity.gid;
    const existing = entity.tryGet(Pixi3DBatchSlot);

    if (existing?.lease === lease && lease.isCurrent(owner)) {
        return markPixi3DDirty(entity);
    }

    if (!lease.bindOwner(owner)) {
        throw new Error('Pixi3D batch slot lease is already owned or stale.');
    }

    try {
        entity.set(Pixi3DBatchSlot, { lease: undefined, owner: undefined });
        const slot = entity.ref(Pixi3DBatchSlot);

        slot.lease = lease;
        slot.owner = owner;
    } catch (error) {
        lease.unbindOwner(owner);

        throw error;
    }

    markPixi3DDirty(entity);

    return entity;
}

/** Synchronizes owned batch slots, preserving allocator generation checks. */
export function createPixi3DBatchSyncSystem(
    readPose: Pixi3DReadPose,
    readPreviousPose: Pixi3DReadPose | undefined,
    getAlpha: () => number,
    mapPose: Pixi3DMapPose,
): SystemFunction {
    const matrix = new Matrix4();
    const quaternion = new Quaternion();

    const syncEntity = (entity: Entity): void => {
        const dirty = entity.has(Pixi3DDirty);

        {
            const slot = entity.ref(Pixi3DBatchSlot);
            const lease = slot.lease;
            const owner = slot.owner;

            if (!lease || !owner || !lease.isCurrent(owner)) {
                if (dirty) {
                    entity.delete(Pixi3DDirty);
                }

                return;
            }

            const current = readPose(entity);

            if (current) {
                const pose = interpolatePixi3DPose(
                    readPreviousPose?.(entity),
                    current,
                    getAlpha(),
                );
                const position = mapPose(pose);
                const scale = scaleAsVector(pose.scale) ?? { x: 1, y: 1, z: 1 };

                matrix.compose(
                    position,
                    pose.quaternion
                        ? quaternion.copyFrom(pose.quaternion)
                        : quaternion.setFromEuler({
                              x: pose.pitch ?? 0,
                              y: pose.yaw ?? 0,
                              z: pose.roll ?? 0,
                          }),
                    scale,
                );

                lease.setMatrix(matrix, owner);
                lease.setVisible(
                    entity.has(Pixi3DVisible) ? entity.ref(Pixi3DVisible).visible : true,
                    owner,
                );
            } else {
                lease.setVisible(false, owner);
            }

            if (dirty) {
                entity.delete(Pixi3DDirty);
            }
        }
    };

    return (_dt, world) => {
        world.query(all(Pixi3DBatchSlot, Pixi3DDynamic))
            .forEach(syncEntity);
        world
            .query(all(Pixi3DBatchSlot, Pixi3DDirty), none(Pixi3DDynamic))
            .forEach(syncEntity);
    };
}

export type {
    BatchedMesh3D,
    Container3D,
    Destroy3DOptions,
    Matrix4,
    Mesh3D,
    PointData3D,
};
