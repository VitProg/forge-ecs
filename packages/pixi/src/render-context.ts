import { resource, type Entity, type World } from '@forge-ecs/core';
import type { Container, Renderer } from 'pixi.js';
import type { PixiDisplayObject, PixiTransform } from './index.js';

/** Generic capability identity shared by rendering integrations. */
export const FORGE_RENDER_CONTEXTS = Symbol.for('forge-ecs.render-contexts.v1');

/** World-owned description of one rendering feature and its actual transform reader. */
export interface PixiRenderContext {
    readonly kind: 'pixi-2d';
    readonly parent: Container;
    readonly focusBounds?: (bounds: {
        x: number;
        y: number;
        width: number;
        height: number;
    }) => void;
    readonly renderer?: Renderer;
    readonly readTransform: (entity: Entity) => PixiTransform | undefined;
    readonly viewFor: (entity: Entity) => PixiDisplayObject | undefined;
    readonly eachView: (
        world: World,
        visit: (entity: Entity, root: PixiDisplayObject) => void,
    ) => void;
    active: boolean;
}

/** Runtime-only contexts. Resource identity, rather than a name, identifies this integration. */
export const PixiRenderContexts = resource<PixiRenderContext[]>({
    name: 'PixiRenderContexts',
    clone: () => {
        return createPixiRenderContextList([]);
    },
    onDelete: (contexts) => {
        for (const context of contexts) {
            context.active = false;
        }
    },
});

/** Marks the resource value with the public, versioned capability identity. */
export function createPixiRenderContextList(
    contexts: PixiRenderContext[],
): PixiRenderContext[] {
    return Object.defineProperty(contexts, FORGE_RENDER_CONTEXTS, { value: true });
}
