import {
    all,
    component,
    createFeature,
    type ComponentDef,
    type Entity,
    type SystemFunction,
} from '@forge-ecs/core';
import type { Container, Sprite } from 'pixi.js';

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
}

/** Per-entity presentation visibility. */
export interface PixiVisibleData {
    visible: boolean;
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
        return { root: undefined, destroy: undefined };
    },
    {
        name: 'PixiView',
        onDelete: (view) => {
            if (view.root) {
                (view.destroy ?? defaultDestroy)(view.root);
                view.root = undefined;
                view.destroy = undefined;
            }
        },
    },
);

/** Visibility component used by the synchronization system. */
export const PixiVisible = component<PixiVisibleData>(
    () => {
        return { visible: true };
    },
    { name: 'PixiVisible' },
);

export interface PixiFeatureOptions<TTransform extends object> {
    /** World-owned parent container, supplied when composing this world's feature. */
    readonly parent: Container;
    /** Typed application transform component. */
    readonly transform: ComponentDef<TTransform>;
    /** Maps application-owned data to Pixi coordinates and radians. */
    readonly readTransform: (value: Readonly<TTransform>) => PixiTransform;
    /** ECS phase used for view creation and synchronization. Defaults to render. */
    readonly phase?: 'update' | 'render';
    /** Order inside the selected ECS phase. */
    readonly order?: number;
}

/** Creates missing entity views and attaches each successful result to its parent. */
export function createPixiCreateSystem(parent: Container): SystemFunction {
    return (_dt, world) => {
        world.query(all(PixiVisual))
            .forEach((entity) => {
                if (entity.has(PixiView)) {
                    return;
                }

                const descriptor = entity.ref(PixiVisual);
                let root: PixiDisplayObject | undefined;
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
                    parent.addChild(root);
                    entity.set(PixiView, { root, destroy: descriptor.destroy });
                } catch (error) {
                    if (root) {
                        try {
                            (descriptor.destroy ?? defaultDestroy)(root);
                        } catch {
                            root.removeFromParent();
                        }
                    } else {
                        for (let index = tracked.length - 1; index >= 0; index--) {
                            const entry = tracked[index];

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
export function createPixiSyncSystem<TTransform extends object>(
    transformDef: ComponentDef<TTransform>,
    readTransform: (value: Readonly<TTransform>) => PixiTransform,
): SystemFunction {
    return (_dt, world) => {
        world.query(all(PixiView, transformDef))
            .forEach((entity) => {
                const root = entity.ref(PixiView).root;

                if (!root) {
                    return;
                }

                const transform = readTransform(entity.read(transformDef));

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
export function createPixiFeature<TTransform extends object>(
    options: PixiFeatureOptions<TTransform>,
) {
    return createFeature({
        registerTypes(world) {
            world.types.component(options.transform);
            world.types.component(PixiVisual);
            world.types.component(PixiView);
            world.types.component(PixiVisible);
        },
        registerSystems(world) {
            const phase = options.phase ?? 'render';
            const add =
                phase === 'render'
                    ? world.systems.addRender.bind(world.systems)
                    : world.systems.addUpdate.bind(world.systems);

            add(createPixiCreateSystem(options.parent), options.order);
            add(
                createPixiSyncSystem(options.transform, options.readTransform),
                options.order,
            );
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
