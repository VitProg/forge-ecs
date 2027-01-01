/** A directed arc. Additional fields such as door IDs are retained in the route. */
export interface Edge<Node> {
    readonly to: Node;
    readonly cost: number;
}

export interface SearchOptions<Node> {
    /** A non-negative lower bound. Omit for Dijkstra's algorithm. */
    readonly heuristic?: (node: Node, goal: Node) => number;
    /** Maximum nodes whose outgoing edges may be visited, excluding the goal. */
    readonly maxExpansions?: number;
}

export type PathResult<Node, Arc> =
    | {
          readonly status: 'found';
          readonly nodes: readonly Node[];
          readonly edges: readonly Arc[];
          readonly cost: number;
          readonly expanded: number;
      }
    | { readonly status: 'unreachable' | 'budget-exhausted'; readonly expanded: number };

interface Entry<Node, Arc> {
    node: Node;
    cost: number;
    priority: number;
    order: number;
    previous?: Entry<Node, Arc>;
    via?: Arc;
}

function earlier(a: Entry<unknown, unknown>, b: Entry<unknown, unknown>): boolean {
    return a.priority < b.priority || (a.priority === b.priority && a.order < b.order);
}

function push<T extends Entry<unknown, unknown>>(heap: T[], entry: T): void {
    let i = heap.length;

    heap.push(entry);

    while (i > 0) {
        const parent = Math.floor((i - 1) / 2);

        if (!earlier(entry, heap[parent]!)) {
            break;
        }

        heap[i] = heap[parent]!;
        i = parent;
    }

    heap[i] = entry;
}

function pop<T extends Entry<unknown, unknown>>(heap: T[]): T {
    const first = heap[0]!;
    const last = heap.pop()!;

    if (heap.length === 0) {
        return first;
    }

    let i = 0;

    while (2 * i + 1 < heap.length) {
        let child = 2 * i + 1;

        if (child + 1 < heap.length && earlier(heap[child + 1]!, heap[child]!)) {
            child++;
        }

        if (!earlier(heap[child]!, last)) {
            break;
        }

        heap[i] = heap[child]!;
        i = child;
    }

    heap[i] = last;

    return first;
}

function weight(value: number): number {
    if (!Number.isFinite(value) || value < 0) {
        throw new RangeError('Expected a finite non-negative path cost or estimate.');
    }

    return value;
}

/** Searches a stable graph. Node identity uses Map equality, ties use discovery order. */
export function findPath<Node, Arc extends Edge<Node> = Edge<Node>>(
    start: Node,
    goal: Node,
    neighbors: (node: Node) => Iterable<Arc>,
    options: SearchOptions<Node> = {},
): PathResult<Node, Arc> {
    const limit = options.maxExpansions ?? Infinity;

    if (limit !== Infinity && (!Number.isSafeInteger(limit) || limit < 0)) {
        throw new RangeError('maxExpansions must be a non-negative integer or Infinity.');
    }

    const estimate = (node: Node) => {
        return weight(options.heuristic?.(node, goal) ?? 0);
    };
    const root: Entry<Node, Arc> = {
        node: start,
        cost: 0,
        priority: estimate(start),
        order: 0,
    };
    const heap = [root];
    const best = new Map([[start, root]]);
    let expanded = 0;
    let order = 0;

    while (heap.length) {
        const current = pop(heap);

        if (best.get(current.node) !== current) {
            continue;
        }

        if (best.get(goal) === current) {
            if (!Number.isFinite(current.cost)) {
                throw new RangeError('The minimum path cost exceeds Number.MAX_VALUE.');
            }

            const nodes: Node[] = [];
            const edges: Arc[] = [];

            for (let it: Entry<Node, Arc> | undefined = current; it; it = it.previous) {
                nodes.push(it.node);

                if (it.via) {
                    edges.push(it.via);
                }
            }

            return {
                status: 'found',
                nodes: nodes.reverse(),
                edges: edges.reverse(),
                cost: current.cost,
                expanded,
            };
        }

        if (expanded >= limit) {
            return { status: 'budget-exhausted', expanded };
        }

        expanded++;

        for (const arc of neighbors(current.node)) {
            const cost = current.cost + weight(arc.cost);
            const previousBest = best.get(arc.to);

            if (previousBest && cost >= previousBest.cost) {
                continue;
            }

            // Keep the parent chain immutable even when a closed node is reopened.
            const next = {
                node: arc.to,
                cost,
                priority: cost + estimate(arc.to),
                order: ++order,
                previous: current,
                via: arc,
            };

            best.set(arc.to, next);
            push(heap, next);
        }
    }

    return { status: 'unreachable', expanded };
}
