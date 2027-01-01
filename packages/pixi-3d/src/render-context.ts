import type { Renderer } from 'pixi.js';
import { resource, type Entity, type World } from '@forge-ecs/core';

const FORGE_RENDER_CONTEXTS = Symbol.for('forge-ecs.render-contexts.v1');

import type { Container3D, View3D } from '@pixi/3d';
import type {
    Pixi3DDisplayObject,
    Pixi3DBatchSlotLease,
    Pixi3DMapPose,
    Pixi3DReadPose,
} from './index.js';

/** A diagnostic target with either a direct scene root or one leased batch slot. */
export type Pixi3DInspectionTarget =
    | { readonly kind: 'node'; readonly node: Container3D }
    | { readonly kind: 'slot'; readonly lease: Pixi3DBatchSlotLease };

/** Session-owned, optional diagnostic rendering. No gameplay resources are owned. */
export interface Pixi3DInspectionHighlight {
    /** Updates the current target. False means the caller should use its fallback. */
    update(target: Pixi3DInspectionTarget): boolean;
    /** Removes diagnostic scene nodes. */
    clear(): void;
    /** Releases diagnostic resources. Safe to call more than once. */
    dispose(): void;
    /** Identifies diagnostic nodes that must be excluded from inspection. */
    owns(node: Container3D): boolean;
}

/** Runtime context of a world-owned 3D rendering feature. */
export interface Pixi3DRenderContext {
    readonly kind: 'pixi-3d';
    readonly parent: Container3D;
    readonly createInspectionHighlight?: () => Promise<Pixi3DInspectionHighlight>;
    readonly focusBounds?: (bounds: Pixi3DBounds) => void;
    readonly view?: View3D;
    readonly renderer?: Renderer;
    readonly readPose: Pixi3DReadPose;
    readonly readPreviousPose?: Pixi3DReadPose;
    readonly getAlpha: () => number;
    readonly mapPose: Pixi3DMapPose;
    readonly viewFor: (entity: Entity) => Pixi3DDisplayObject | undefined;
    readonly eachView: (
        world: World,
        visit: (entity: Entity, root: Pixi3DDisplayObject) => void,
    ) => void;
    readonly eachSlot: (
        world: World,
        visit: (entity: Entity, lease: Pixi3DBatchSlotLease) => void,
    ) => void;
    active: boolean;
}

/** Runtime-only token; it deliberately has no persistence identity. */
export const Pixi3DRenderContexts = resource<Pixi3DRenderContext[]>({
    name: 'Pixi3DRenderContexts',
    clone: () => {
        return createPixi3DRenderContextList([]);
    },
    onDelete: (contexts) => {
        for (const context of contexts) {
            context.active = false;
        }
    },
});

/** Marks a resource value with the public, versioned capability identity. */
export function createPixi3DRenderContextList(
    contexts: Pixi3DRenderContext[],
): Pixi3DRenderContext[] {
    return Object.defineProperty(contexts, FORGE_RENDER_CONTEXTS, { value: true });
}

/** World-space bounds passed to an application-owned camera controller. */
export interface Pixi3DBounds {
    min: { x: number; y: number; z: number };
    max: { x: number; y: number; z: number };
}
