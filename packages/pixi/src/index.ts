import {
    PixiRenderContexts,
    createPixiRenderContextList,
    type PixiRenderContext,
} from './render-context.js';
import {
    all,
    component,
    createFeature,
    event,
    type Entity,
    type EntityGID,
    type ComponentDef,
    type CallOnceSystem,
    type SystemFunction,
} from '@forge-ecs/core';
import type { Container, FederatedPointerEvent, Sprite, Renderer } from 'pixi.js';

export {
    PixiRenderContexts,
    FORGE_RENDER_CONTEXTS,
    type PixiRenderContext,
} from './render-context.js';
import {
    createPointerSelectionGesture,
    type PointerSelectionPolicy,
    type PointerSelectionSample,
} from './pointer-selection.js';

/** A Pixi display object directly owned by one ECS entity. */
export type PixiDisplayObject = Container | Sprite;

/** Registers partially built display trees so a throwing factory can roll them back. */
export interface PixiCreationScope {
    track(root: PixiDisplayObject, destroy?: (root: PixiDisplayObject) => void): void;
}

/** Creates an entity-specific Pixi root. Shared textures and sources remain externally owned. */
export interface PixiVisualData {
    readonly create: (entity: Entity, scope: PixiCreationScope) => PixiDisplayObject;
    readonly destroy?: (root: PixiDisplayObject) => void;
}

/** Position and optional rotation applied to the Pixi root during sync. */
export interface PixiTransform {
    readonly x: number;
    readonly y: number;
    readonly rotation?: number;
    readonly scale?: PixiScale2D;
}

/** ECS reference to a live Pixi root. Removing this component releases its instance. */
export interface PixiViewData {
    root: PixiDisplayObject | undefined;
    destroy: ((root: PixiDisplayObject) => void) | undefined;
    pointerDown: ((event: FederatedPointerEvent) => void) | undefined;
    pointerMove: ((event: FederatedPointerEvent) => void) | undefined;
    pointerUp: ((event: FederatedPointerEvent) => void) | undefined;
    pointerUpOutside: ((event: FederatedPointerEvent) => void) | undefined;
    pointerCancel: ((event: FederatedPointerEvent) => void) | undefined;
}

/** Per-entity presentation visibility. */
export interface PixiVisibleData {
    visible: boolean;
}

/** Durable exact entity identity emitted by a direct root selection gesture. */
export interface PixiSelectionRequestData {
    readonly target: EntityGID;
}

/** Direct root selection channel. Consumers resolve the GID against their current World. */
export const PixiSelectionRequest = event<PixiSelectionRequestData>({
    name: 'PixiSelectionRequest',
});

/** Explicit request to clear application-owned selection from the background target. */
export type PixiSelectionClearRequestData = Readonly<Record<string, never>>;

export const PixiSelectionClearRequest = event<PixiSelectionClearRequestData>({
    name: 'PixiSelectionClearRequest',
});

function releasePixiView(view: PixiViewData): void {
    const root = view.root;

    if (!root) {
        return;
    }

    const errors: unknown[] = [];

    for (const [eventName, handler] of [
        ['pointerdown', view.pointerDown],
        ['pointermove', view.pointerMove],
        ['pointerup', view.pointerUp],
        ['pointerupoutside', view.pointerUpOutside],
        ['pointercancel', view.pointerCancel],
    ] as const) {
        if (!handler) {
            continue;
        }

        try {
            root.off(eventName, handler);
        } catch (error) {
            errors.push(error);
        }
    }

    view.pointerDown = undefined;
    view.pointerMove = undefined;
    view.pointerUp = undefined;
    view.pointerUpOutside = undefined;
    view.pointerCancel = undefined;
    view.root = undefined;
    const destroy = view.destroy ?? defaultDestroy;

    view.destroy = undefined;

    try {
        destroy(root);
    } catch (error) {
        errors.push(error);

        try {
            root.removeFromParent();
            root.destroy({ children: true, texture: false, textureSource: false });
        } catch (fallbackError) {
            errors.push(fallbackError);
        }
    }

    if (errors.length > 0) {
        throw new AggregateError(errors, 'Pixi view cleanup failed');
    }
}

function defaultDestroy(root: PixiDisplayObject): void {
    root.removeFromParent();
    root.destroy({ children: true, texture: false, textureSource: false });
}

/** Typed model descriptor stored on the entity until its view is created. */
export const PixiVisual = component<PixiVisualData>(
    () => {
        return {
            create: () => {
                throw new Error('PixiVisual.create must be provided.');
            },
        };
    },
    { name: 'PixiVisual' },
);

/** Typed reference whose onDelete hook releases the entity-owned display tree. */
export const PixiView = component<PixiViewData>(
    () => {
        return createEmptyPixiView();
    },
    {
        name: 'PixiView',
        clone: () => {
            return createEmptyPixiView();
        },
        onDelete: releasePixiView,
    },
);

function createEmptyPixiView(): PixiViewData {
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

/** Visibility component used by the synchronization system. */
export const PixiVisible = component<PixiVisibleData>(
    () => {
        return { visible: true };
    },
    { name: 'PixiVisible' },
);

export interface PixiFeatureBaseOptions {
    /** World-owned parent container, supplied when composing this world's feature. */
    readonly parent: Container;
    /** Optional renderer for canvas inspection and coordinate mapping. */
    readonly renderer?: Renderer;
    /** Application-owned camera controller for explicit diagnostic focus. */
    readonly focusBounds?: PixiRenderContext['focusBounds'];
    /** Enables selection requests for roots and the optional background target. Defaults to true. */
    readonly picking?: boolean;
    /** Pointer gesture policy and optional interactive background target. */
    readonly selection?: PixiSelectionOptions;
    /** ECS phase used for view creation and synchronization. Defaults to render. */
    readonly phase?: 'update' | 'render';
    /** Order inside the selected ECS phase. */
    readonly order?: number;
}

/** Pointer selection behavior shared with the Pixi 3D adapter. */
/** Selection gesture and optional scene-owned background target. */
export interface PixiSelectionOptions {
    readonly gesture?: PointerSelectionPolicy;
    readonly backgroundTarget?: PixiDisplayObject;
}

/** Ordinary or numeric component data with Pixi's standard 2D position shape. */
export interface PixiPosition2D {
    readonly x: number;
    readonly y: number;
}

/** Optional rotation component shape, expressed in radians. */
export interface PixiRotation2D {
    readonly angle: number;
}

/** Optional non-uniform 2D scale component shape. */
export interface PixiScale2D {
    readonly x: number;
    readonly y: number;
}

/** Primary typed binding API, with an explicit advanced reader alternative. */
export type PixiFeatureOptions<
    TPosition extends PixiPosition2D = PixiPosition2D,
    TRotation extends PixiRotation2D = PixiRotation2D,
    TScale extends PixiScale2D = PixiScale2D,
> = PixiFeatureBaseOptions &
    (
        | {
              readonly position: ComponentDef<TPosition>;
              readonly rotation?: ComponentDef<TRotation>;
              readonly scale?: ComponentDef<TScale>;
              readonly readTransform?: never;
          }
        | {
              readonly position?: never;
              readonly rotation?: never;
              readonly scale?: never;
              readonly readTransform: (entity: Entity) => PixiTransform | undefined;
          }
    );

/** Creates missing entity views and attaches each successful result to its parent. */
export function createPixiCreateSystem(
    parent: Container,
    picking = true,
    selection: PixiSelectionOptions = {},
): SystemFunction {
    return (_dt, world) => {
        world.query(all(PixiVisual))
            .forEach((entity) => {
                if (entity.tryGet(PixiView)?.root) {
                    return;
                }

                const descriptor = entity.ref(PixiVisual);
                let root: PixiDisplayObject | undefined;
                let rootOwned = false;
                let pointerDown: ((event: FederatedPointerEvent) => void) | undefined;
                let pointerMove: ((event: FederatedPointerEvent) => void) | undefined;
                let pointerUp: ((event: FederatedPointerEvent) => void) | undefined;
                let pointerUpOutside:
                    ((event: FederatedPointerEvent) => void) | undefined;
                let pointerCancel: ((event: FederatedPointerEvent) => void) | undefined;
                const tracked: Array<{
                    root: PixiDisplayObject;
                    destroy?: (root: PixiDisplayObject) => void;
                }> = [];
                const scope: PixiCreationScope = {
                    track: (trackedRoot, destroy) => {
                        tracked.push({
                            root: trackedRoot,
                            ...(destroy ? { destroy } : {}),
                        });
                    },
                };

                try {
                    root = descriptor.create(entity, scope);

                    if (root.parent) {
                        throw new Error(
                            'Pixi visual factory must return an unattached root.',
                        );
                    }

                    rootOwned = true;

                    if (picking) {
                        root.eventMode = 'static';
                    }

                    parent.addChild(root);
                    const gesture = selection.gesture ?? { mode: 'pointerdown' as const };
                    const sendSelection = (): void => {
                        world.sendEvent(PixiSelectionRequest, { target: entity.gid });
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

                    entity.set(PixiView, {
                        root: undefined,
                        destroy: undefined,
                        pointerDown: undefined,
                        pointerMove: undefined,
                        pointerUp: undefined,
                        pointerUpOutside: undefined,
                        pointerCancel: undefined,
                    });
                    const view = entity.ref(PixiView);

                    view.root = root;
                    view.destroy = descriptor.destroy;
                    view.pointerDown = pointerDown;
                    view.pointerMove = pointerMove;
                    view.pointerUp = pointerUp;
                    view.pointerUpOutside = pointerUpOutside;
                    view.pointerCancel = pointerCancel;
                } catch (error) {
                    if (root && rootOwned) {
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
                        const roots = tracked.filter((entry, entryIndex) => {
                            return (
                                tracked.findIndex((candidate) => {
                                    return candidate.root === entry.root;
                                }) === entryIndex &&
                                !tracked.some((candidate) => {
                                    let current = entry.root.parent;

                                    while (current) {
                                        if (current === candidate.root) {
                                            return candidate !== entry;
                                        }

                                        current = current.parent;
                                    }

                                    return false;
                                })
                            );
                        });

                        for (let index = roots.length - 1; index >= 0; index--) {
                            const entry = roots[index];

                            if (!entry) {
                                continue;
                            }

                            try {
                                (entry.destroy ?? defaultDestroy)(entry.root);
                            } catch {
                                entry.root.removeFromParent();
                            }
                        }
                    }

                    throw error;
                }
            });
    };
}

/** Registers one explicit background target without changing its hit area or event mode. */
function createPixiBackgroundSelectionSystem(
    target: PixiDisplayObject,
    picking: boolean,
    selection: PixiSelectionOptions,
): CallOnceSystem {
    let pointerDown: ((event: FederatedPointerEvent) => void) | undefined;
    let pointerMove: ((event: FederatedPointerEvent) => void) | undefined;
    let pointerUp: ((event: FederatedPointerEvent) => void) | undefined;
    let pointerUpOutside: ((event: FederatedPointerEvent) => void) | undefined;
    let pointerCancel: ((event: FederatedPointerEvent) => void) | undefined;

    return {
        init(world): void {
            if (!picking) {
                return;
            }

            const gesture = selection.gesture ?? { mode: 'pointerdown' as const };
            const sendClear = (): void => {
                world.sendEvent(PixiSelectionClearRequest, {});
            };

            if (gesture.mode === 'pointerdown') {
                pointerDown = (event) => {
                    if (event.target === target) {
                        sendClear();
                    }
                };
            } else {
                const tracker = createPointerSelectionGesture(
                    gesture.movementThresholdPx ?? 5,
                );

                pointerDown = (event) => {
                    if (event.target === target) {
                        tracker.pointerDown(readPointerSelectionSample(event));
                    }
                };
                pointerMove = (event) => {
                    tracker.pointerMove(readPointerSelectionSample(event));
                };
                pointerUp = (event) => {
                    if (
                        event.target === target &&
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

function readPointerSelectionSample(
    event: FederatedPointerEvent,
): PointerSelectionSample {
    return {
        pointerId: event.pointerId,
        x: event.global.x,
        y: event.global.y,
    };
}

/** Synchronizes entity transforms and optional visibility to already-created Pixi views. */
export function createPixiSyncSystem(
    readTransform: (entity: Entity) => PixiTransform | undefined,
): SystemFunction {
    return (_dt, world) => {
        world.query(all(PixiView))
            .forEach((entity) => {
                const root = entity.ref(PixiView).root;

                if (!root) {
                    return;
                }

                const transform = readTransform(entity);

                if (!transform) {
                    return;
                }

                root.position.set(transform.x, transform.y);

                if (transform.rotation !== undefined) {
                    root.rotation = transform.rotation;
                }

                if (transform.scale) {
                    root.scale.set(transform.scale.x, transform.scale.y);
                }

                root.visible = entity.has(PixiVisible)
                    ? entity.ref(PixiVisible).visible
                    : true;
            });
    };
}

/** Creates a world-specific Pixi feature without retaining shared mutable app state. */
export function createPixiFeature<
    TPosition extends PixiPosition2D = PixiPosition2D,
    TRotation extends PixiRotation2D = PixiRotation2D,
    TScale extends PixiScale2D = PixiScale2D,
>(options: PixiFeatureOptions<TPosition, TRotation, TScale>) {
    if ('position' in options && options.position) {
        return createBoundPixiFeature(options);
    }

    return createPixiFeatureWithReader(options, options.readTransform);
}

function createBoundPixiFeature<
    TPosition extends PixiPosition2D,
    TRotation extends PixiRotation2D,
    TScale extends PixiScale2D,
>(
    options: PixiFeatureBaseOptions & {
        readonly position: ComponentDef<TPosition>;
        readonly rotation?: ComponentDef<TRotation>;
        readonly scale?: ComponentDef<TScale>;
    },
) {
    return createPixiFeatureWithReader(
        options,
        (entity) => {
            const position = entity.tryGet(options.position);

            if (
                !position ||
                !Number.isFinite(position.x) ||
                !Number.isFinite(position.y)
            ) {
                return undefined;
            }

            const rotation = options.rotation
                ? entity.tryGet(options.rotation)
                : undefined;
            const scale = options.scale ? entity.tryGet(options.scale) : undefined;

            return {
                x: position.x,
                y: position.y,
                ...(rotation && Number.isFinite(rotation.angle)
                    ? { rotation: rotation.angle }
                    : {}),
                ...(scale && Number.isFinite(scale.x) && Number.isFinite(scale.y)
                    ? { scale }
                    : {}),
            };
        },
        (world) => {
            world.types.component(options.position);

            if (options.rotation) {
                world.types.component(options.rotation);
            }

            if (options.scale) {
                world.types.component(options.scale);
            }
        },
    );
}

function createPixiFeatureWithReader(
    options: PixiFeatureBaseOptions,
    readTransform: (entity: Entity) => PixiTransform | undefined,
    registerBindings?: (world: import('@forge-ecs/core').World) => void,
) {
    validatePixiSelectionOptions(options.selection);

    return createFeature({
        registerServices(world) {
            const context: PixiRenderContext = {
                kind: 'pixi-2d',
                parent: options.parent,
                readTransform,
                active: true,
                ...(options.focusBounds ? { focusBounds: options.focusBounds } : {}),
                viewFor: (entity) => {
                    return entity.tryGet(PixiView)?.root;
                },
                eachView: (world, visit) => {
                    world.query(all(PixiView))
                        .forEach((entity) => {
                            const root = entity.tryGet(PixiView)?.root;

                            if (root) {
                                visit(entity, root);
                            }
                        });
                },
                ...(options.renderer ? { renderer: options.renderer } : {}),
            };
            const contexts = world.tryGetResource(PixiRenderContexts);

            if (contexts) {
                contexts.push(context);
            } else {
                world.setResource(
                    PixiRenderContexts,
                    createPixiRenderContextList([context]),
                );
            }
        },
        registerTypes(world) {
            world.types.component(PixiVisual);
            world.types.component(PixiView);
            world.types.component(PixiVisible);
            world.types.event(PixiSelectionRequest);
            world.types.event(PixiSelectionClearRequest);
            registerBindings?.(world);
        },
        registerSystems(world) {
            const phase = options.phase ?? 'render';
            const add =
                phase === 'render'
                    ? world.systems.addRender.bind(world.systems)
                    : world.systems.addUpdate.bind(world.systems);

            add(
                createPixiCreateSystem(
                    options.parent,
                    options.picking ?? true,
                    options.selection,
                ),
                options.order,
            );
            add(createPixiSyncSystem(readTransform), options.order);

            if (options.selection?.backgroundTarget) {
                world.systems.addCallOnce(
                    createPixiBackgroundSelectionSystem(
                        options.selection.backgroundTarget,
                        options.picking ?? true,
                        options.selection,
                    ),
                );
            }
        },
    });
}

function validatePixiSelectionOptions(selection: PixiSelectionOptions | undefined): void {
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

/** Creates an entity's model descriptor without storing Pixi objects outside ECS. */
export function setPixiVisual(
    entity: Entity,
    create: PixiVisualData['create'],
    destroy?: PixiVisualData['destroy'],
): Entity {
    const descriptor: PixiVisualData = destroy ? { create, destroy } : { create };

    entity.set(PixiVisual, descriptor);

    return entity;
}

/** Explicitly releases a view component, invoking the same idempotent ECS cleanup path. */
export function destroyPixiView(entity: Entity): boolean {
    return entity.delete(PixiView);
}

export { createPointerSelectionGesture } from './pointer-selection.js';
export type {
    PointerSelectionGesture as PointerSelectionGestureTracker,
    PointerSelectionPolicy,
    PointerSelectionSample,
} from './pointer-selection.js';

export type { Container, Sprite } from 'pixi.js';
