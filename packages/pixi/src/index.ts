import {
    all,
    component,
    createFeature,
    event,
    type Entity,
    type EntityGID,
    type SystemFunction,
} from '@forge-ecs/core';
import type { Container, FederatedPointerEvent, Sprite } from 'pixi.js';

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
}

/** ECS reference to a live Pixi root. Removing this component releases its instance. */
export interface PixiViewData {
    root: PixiDisplayObject | undefined;
    destroy: ((root: PixiDisplayObject) => void) | undefined;
    pointerDown: ((event: FederatedPointerEvent) => void) | undefined;
}

/** Per-entity presentation visibility. */
export interface PixiVisibleData {
    visible: boolean;
}

/** Durable exact entity identity emitted when a Pixi view receives pointerdown. */
export interface PixiSelectionRequestData {
    readonly target: EntityGID;
}

/** Shared selection request channel. Consumers resolve the GID against their current World. */
export const PixiSelectionRequest = event<PixiSelectionRequestData>({
    name: 'PixiSelectionRequest',
});

function releasePixiView(view: PixiViewData): void {
    const root = view.root;

    if (!root) {
        return;
    }

    const errors: unknown[] = [];

    if (view.pointerDown) {
        try {
            root.off('pointerdown', view.pointerDown);
        } catch (error) {
            errors.push(error);
        }
    }

    view.pointerDown = undefined;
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
        return { root: undefined, destroy: undefined, pointerDown: undefined };
    },
    {
        name: 'PixiView',
        clone: () => {
            return { root: undefined, destroy: undefined, pointerDown: undefined };
        },
        onDelete: releasePixiView,
    },
);

/** Visibility component used by the synchronization system. */
export const PixiVisible = component<PixiVisibleData>(
    () => {
        return { visible: true };
    },
    { name: 'PixiVisible' },
);

export interface PixiFeatureOptions {
    /** World-owned parent container, supplied when composing this world's feature. */
    readonly parent: Container;
    /** Reads any registered transform components or returns undefined when no transform is present. */
    readonly readTransform: (entity: Entity) => PixiTransform | undefined;
    /** Enables pointerdown selection requests. Defaults to true. */
    readonly picking?: boolean;
    /** ECS phase used for view creation and synchronization. Defaults to render. */
    readonly phase?: 'update' | 'render';
    /** Order inside the selected ECS phase. */
    readonly order?: number;
}

/** Creates missing entity views and attaches each successful result to its parent. */
export function createPixiCreateSystem(
    parent: Container,
    picking = true,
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
                    pointerDown = picking
                        ? (_event) => {
                              world.sendEvent(PixiSelectionRequest, {
                                  target: entity.gid,
                              });
                          }
                        : undefined;

                    if (pointerDown) {
                        root.on('pointerdown', pointerDown);
                    }

                    entity.set(PixiView, {
                        root: undefined,
                        destroy: undefined,
                        pointerDown: undefined,
                    });
                    const view = entity.ref(PixiView);

                    view.root = root;
                    view.destroy = descriptor.destroy;
                    view.pointerDown = pointerDown;
                } catch (error) {
                    if (root && rootOwned) {
                        if (pointerDown) {
                            try {
                                root.off('pointerdown', pointerDown);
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

                root.visible = entity.has(PixiVisible)
                    ? entity.ref(PixiVisible).visible
                    : true;
            });
    };
}

/** Creates a world-specific Pixi feature without retaining shared mutable app state. */
export function createPixiFeature(options: PixiFeatureOptions) {
    return createFeature({
        registerTypes(world) {
            world.types.component(PixiVisual);
            world.types.component(PixiView);
            world.types.component(PixiVisible);
            world.types.event(PixiSelectionRequest);
        },
        registerSystems(world) {
            const phase = options.phase ?? 'render';
            const add =
                phase === 'render'
                    ? world.systems.addRender.bind(world.systems)
                    : world.systems.addUpdate.bind(world.systems);

            add(
                createPixiCreateSystem(options.parent, options.picking ?? true),
                options.order,
            );
            add(createPixiSyncSystem(options.readTransform), options.order);
        },
    });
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

export type { Container, Sprite } from 'pixi.js';
