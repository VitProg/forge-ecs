import type { Entity } from '../entity.js';
import type { TraverseOptions } from '../query-filters.js';

export type GraphDirection = 'outgoing' | 'incoming';

export interface NormalizedGraphOptions {
    readonly maxDepth: number;
    readonly includeStart: boolean;
    readonly direction: GraphDirection;
}

export function normalizeGraphOptions(options: TraverseOptions): NormalizedGraphOptions {
    const maxDepth = options.maxDepth ?? Infinity;
    const direction = options.direction ?? 'outgoing';

    if (
        options.maxDepth !== undefined &&
        (!Number.isSafeInteger(maxDepth) || maxDepth < 0)
    ) {
        throw new RangeError('Invalid graph maxDepth');
    }

    if (options.includeStart !== undefined && typeof options.includeStart !== 'boolean') {
        throw new TypeError('Invalid includeStart');
    }

    if (direction !== 'outgoing' && direction !== 'incoming') {
        throw new TypeError('Invalid graph direction');
    }

    return { maxDepth, includeStart: options.includeStart ?? false, direction };
}

export function traverseGraph(
    start: Entity,
    direction: GraphDirection,
    maxDepth: number,
    includeStart: boolean,
    neighbors: (entity: Entity, direction: GraphDirection) => readonly Entity[],
    includeCycleRoot = false,
): Entity[] {
    const visited = new Set([start.id]);
    const result: Entity[] = includeStart ? [start] : [];
    let hasRoot = includeStart;
    const queue: { entity: Entity; depth: number }[] = [{ entity: start, depth: 0 }];

    for (let cursor = 0; cursor < queue.length; cursor++) {
        const current = queue[cursor]!;

        if (current.depth >= maxDepth) {
            continue;
        }

        for (const next of neighbors(current.entity, direction)) {
            if (next === start && includeCycleRoot && !hasRoot) {
                result.push(start);
                hasRoot = true;
            }

            if (visited.has(next.id)) {
                continue;
            }

            visited.add(next.id);
            result.push(next);
            queue.push({ entity: next, depth: current.depth + 1 });
        }
    }

    return result;
}

export function findGraphPath(
    start: Entity,
    target: Entity,
    direction: GraphDirection,
    maxDepth: number,
    includeStart: boolean,
    neighbors: (entity: Entity, direction: GraphDirection) => readonly Entity[],
): Entity[] {
    if (start === target && includeStart) {
        return [start];
    }

    const parents = new Map<Entity, Entity | undefined>([[start, undefined]]);
    const queue = [{ entity: start, depth: 0 }];

    for (let cursor = 0; cursor < queue.length; cursor++) {
        const current = queue[cursor]!;

        if (current.depth >= maxDepth) {
            continue;
        }

        for (const next of neighbors(current.entity, direction)) {
            if (next === target) {
                const path: Entity[] = [current.entity];

                while (parents.get(path[path.length - 1]!)) {
                    path.push(parents.get(path[path.length - 1]!)!);
                }

                path.reverse();
                path.push(next);

                return path;
            }

            if (!parents.has(next)) {
                parents.set(next, current.entity);
                queue.push({ entity: next, depth: current.depth + 1 });
            }
        }
    }

    return [];
}
