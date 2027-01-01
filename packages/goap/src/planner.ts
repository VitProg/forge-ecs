import { applyEffects, matches } from './domain.js';
import type { GoapAction, GoapCondition, GoapDomain, GoapFacts } from './domain.js';

export interface GoapSearchOptions {
    readonly maxExpansions?: number;
    /** Include the root state followed by the expected state after each action. */
    readonly includeStates?: boolean;
}

export interface GoapPlan {
    readonly status: 'found';
    readonly cost: number;
    readonly steps: readonly string[];
    readonly states?: readonly number[];
}

export type GoapPlanResult =
    | GoapPlan
    | { readonly status: 'unreachable' }
    | { readonly status: 'budget-exhausted' };

interface SearchNode {
    readonly state: number;
    readonly cost: number;
    readonly sequence: number;
    readonly via?: string;
    readonly previous?: SearchNode;
}

function precedes(a: SearchNode, b: SearchNode): boolean {
    return a.cost < b.cost || (a.cost === b.cost && a.sequence < b.sequence);
}

class Frontier {
    private readonly nodes: SearchNode[] = [];

    peek(): SearchNode | undefined {
        return this.nodes[0];
    }

    push(node: SearchNode): void {
        const nodes = this.nodes;
        let index = nodes.length;

        while (index > 0) {
            const parent = Math.floor((index - 1) / 2);
            const parentNode = nodes[parent]!;

            if (!precedes(node, parentNode)) {
                break;
            }

            nodes[index] = parentNode;
            index = parent;
        }

        nodes[index] = node;
    }

    pop(): void {
        const nodes = this.nodes;
        const last = nodes.pop();

        if (!last || nodes.length === 0) {
            return;
        }

        let index = 0;

        while (index * 2 + 1 < nodes.length) {
            const left = index * 2 + 1;
            const right = left + 1;
            const child =
                right < nodes.length && precedes(nodes[right]!, nodes[left]!)
                    ? right
                    : left;
            const childNode = nodes[child]!;

            if (!precedes(childNode, last)) {
                break;
            }

            nodes[index] = childNode;
            index = child;
        }

        nodes[index] = last;
    }
}

function buildPlan(node: SearchNode, includeStates: boolean): GoapPlan {
    const steps: string[] = [];
    const states = includeStates ? [node.state] : undefined;
    let cursor = node;

    while (cursor.previous) {
        steps.push(cursor.via!);
        cursor = cursor.previous;
        states?.push(cursor.state);
    }

    return Object.freeze({
        status: 'found',
        cost: node.cost,
        steps: Object.freeze(steps.reverse()),
        ...(states ? { states: Object.freeze(states.reverse()) } : {}),
    });
}

export function validateBudget(value: number): void {
    if (!Number.isSafeInteger(value) || value < 0) {
        throw new RangeError('GOAP expansion budget must be a nonnegative safe integer.');
    }
}

/** Resumable search. Only expanding neighbors charges a budget unit. */
export class GoapSearch {
    private readonly frontier = new Frontier();

    private readonly best = new Map<number, SearchNode>();

    private sequence = 0;

    private expanded = 0;

    private result: GoapPlanResult | undefined;

    constructor(
        private readonly actions: readonly GoapAction[],
        start: number,
        private readonly goal: GoapCondition,
        private readonly limit: number,
        private readonly includeStates: boolean,
    ) {
        const root = { state: start, cost: 0, sequence: this.sequence++ };

        this.best.set(start, root);
        this.frontier.push(root);
    }

    advance(quota: number): {
        readonly expansions: number;
        readonly result: GoapPlanResult | undefined;
    } {
        let expansions = 0;

        while (!this.result) {
            const next = this.frontier.peek();

            if (!next) {
                this.result = { status: 'unreachable' };
                break;
            }

            if (this.best.get(next.state) !== next) {
                this.frontier.pop();
                continue;
            }

            if (matches(this.goal, next.state)) {
                this.result = buildPlan(next, this.includeStates);
                break;
            }

            if (this.expanded === this.limit) {
                this.result = { status: 'budget-exhausted' };
                break;
            }

            if (expansions === quota) {
                break;
            }

            this.frontier.pop();
            this.expand(next);
            this.expanded++;
            expansions++;
        }

        return { expansions, result: this.result };
    }

    private expand(node: SearchNode): void {
        for (const action of this.actions) {
            if (!matches(action.requires, node.state)) {
                continue;
            }

            const state = applyEffects(action.effects, node.state);
            const cost = node.cost + action.cost;
            const existing = this.best.get(state);

            if (existing && existing.cost <= cost) {
                continue;
            }

            const next: SearchNode = {
                state,
                cost,
                sequence: this.sequence++,
                via: action.id,
                previous: node,
            };

            this.best.set(state, next);
            this.frontier.push(next);
        }
    }
}

/** Finds a minimum-cost plan by searching complete world states. */
export function planGoap<Fact extends string>(
    domain: GoapDomain<Fact>,
    start: number,
    goal: GoapFacts<NoInfer<Fact>>,
    options: GoapSearchOptions = {},
): GoapPlanResult {
    const limit = options.maxExpansions ?? Number.MAX_SAFE_INTEGER;

    domain.validateState(start);
    validateBudget(limit);

    const search = new GoapSearch(
        domain.actions,
        start,
        domain.condition(goal),
        limit,
        options.includeStates ?? false,
    );

    return search.advance(limit).result!;
}
