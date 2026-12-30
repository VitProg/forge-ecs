import {
    all,
    component,
    createFeature,
    none,
    tag,
    type Entity,
    type EntityGID,
    type SystemFunction,
} from '@forge-ecs/core';
import { BatchedMesh3D, Container3D, Matrix4, Mesh3D, Quaternion } from '@pixi/3d';
import type { Destroy3DOptions, PointData3D } from '@pixi/3d';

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
}

/** Optional entity-owned visibility value. */
export interface Pixi3DVisibleData {
    visible: boolean;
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
        return { root: undefined, destroy: undefined };
    },
    {
        name: 'Pixi3DView',
        clone: () => {
            return { root: undefined, destroy: undefined };
        },
        onDelete(view) {
            const root = view.root;

            view.root = undefined;
            const destroy = view.destroy ?? defaultDestroy;

            view.destroy = undefined;

            if (root) {
                try {
                    destroy(root);
                } catch (error) {
                    try {
                        defaultDestroy(root);
                    } catch (fallbackError) {
                        throw new AggregateError(
                            [error, fallbackError],
                            'Pixi3D view cleanup and fallback failed',
                        );
                    }

                    throw error;
                }
            }
        },
    },
);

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
        ...(scale ? { scale } : {}),
    };
}

/** Reads application-owned logical pose components for one entity. */
export type Pixi3DReadPose = (entity: Entity) => Pixi3DPose | undefined;

/** Converts a logical pose to a world position, normally through mapLogicalXYToWorldXZ. */
export type Pixi3DMapPose = (pose: Readonly<Pixi3DPose>) => Pixi3DWorldPosition;

/** Feature options for direct 3D roots. */
export interface Pixi3DFeatureOptions {
    readonly parent: Container3D;
    readonly readPose: Pixi3DReadPose;
    readonly readPreviousPose?: Pixi3DReadPose;
    readonly getAlpha: () => number;
    readonly mapPose: Pixi3DMapPose;
    readonly phase?: 'update' | 'render';
    readonly order?: number;
}

/** Creates entity roots and parent-attaches them once. */
export function createPixi3DCreateSystem(parent: Container3D): SystemFunction {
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

                try {
                    root = descriptor.create(entity, scope);

                    if (root.parent) {
                        throw new Error(
                            'Pixi3DVisual factory must return an unattached root.',
                        );
                    }

                    ownedRoot = true;
                    parent.addChild(root);
                    setPixi3DView(entity, root, descriptor.destroy);

                    if (!entity.has(Pixi3DDirty)) {
                        entity.setTag(Pixi3DDirty);
                    }
                } catch (error) {
                    if (root && ownedRoot) {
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

function applyPose(
    root: Pixi3DDisplayObject,
    pose: Readonly<Pixi3DPose>,
    mapPose: Pixi3DMapPose,
): void {
    const position = mapPose(pose);

    root.position.set(position.x, position.y, position.z);
    root.rotation.set(pose.pitch ?? 0, pose.yaw ?? 0, pose.roll ?? 0);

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
export function createPixi3DFeature(options: Pixi3DFeatureOptions) {
    return createFeature({
        registerTypes(world) {
            world.types
                .component(Pixi3DVisual)
                .component(Pixi3DView)
                .component(Pixi3DVisible)
                .component(Pixi3DBatchSlot)
                .tag(Pixi3DDynamic)
                .tag(Pixi3DDirty);
        },
        registerSystems(world) {
            const phase = options.phase ?? 'render';
            const add =
                phase === 'render'
                    ? world.systems.addRender.bind(world.systems)
                    : world.systems.addUpdate.bind(world.systems);

            add(createPixi3DCreateSystem(options.parent), options.order);
            add(
                createPixi3DSyncSystem(
                    options.readPose,
                    options.readPreviousPose,
                    options.getAlpha,
                    options.mapPose,
                ),
                options.order,
            );
            add(
                createPixi3DBatchSyncSystem(
                    options.readPose,
                    options.readPreviousPose,
                    options.getAlpha,
                    options.mapPose,
                ),
                options.order,
            );
        },
    });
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
): Entity {
    const current = entity.tryGet(Pixi3DView);

    if (current?.root === root) {
        current.destroy = destroy ?? undefined;

        return entity;
    }

    entity.set(Pixi3DView, { root: undefined, destroy: undefined });
    const view = entity.ref(Pixi3DView);

    view.root = root;
    view.destroy = destroy ?? undefined;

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
                    quaternion.setFromEuler({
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
