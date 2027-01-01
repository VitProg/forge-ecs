import { component } from '@forge-ecs/core';
import type { Entity, EntityGID, World } from '@forge-ecs/core';
import { applyEffects, matches } from './domain.js';
import type { GoapAction, GoapCondition, GoapDomain, GoapFacts } from './domain.js';
import { GoapSearch, validateBudget } from './planner.js';
import type { GoapPlan, GoapPlanResult } from './planner.js';

export interface GoapGoal<Fact extends string = string> {
    readonly id: string;
    readonly facts: GoapFacts<Fact>;
}

/** Immutable execution ticket for exactly one attempt at a plan step. */
export interface GoapStep {
    readonly entity: Entity;
    readonly gid: EntityGID;
    readonly goalId: string;
    readonly goalRevision: number;
    readonly actionId: string;
    readonly stepIndex: number;
    readonly executionId: number;
}

export type GoapStepResult = 'running' | 'succeeded' | 'failed';
export type GoapCancelReason =
    | 'goal-changed'
    | 'replan-requested'
    | 'step-failed'
    | 'conditions-changed'
    | 'agent-removed'
    | 'entity-removed'
    | 'disposed';

export interface GoapControllerOptions {
    readonly readFacts: (entity: Entity) => number;
    readonly start: (step: GoapStep) => GoapStepResult;
    readonly update?: (step: GoapStep, dtSeconds: number) => GoapStepResult;
    /**
     * Releases application work and reservations for a canceled or failed step.
     * During Core teardown the entity can already be stale and structural writes
     * to the world are unavailable. Use the ticket to release owned work.
     */
    readonly cancel?: (step: GoapStep, reason: GoapCancelReason) => void;
    readonly maxExpansionsPerTick?: number;
    readonly maxExpansionsPerRequest?: number;
    readonly includeStates?: boolean;
    readonly order?: number;
}

export interface GoapAgentSnapshot {
    readonly goalId: string;
    readonly goalRevision: number;
    readonly status:
        'planning' | 'running' | 'succeeded' | 'unreachable' | 'budget-exhausted';
    readonly plan?: GoapPlan;
    readonly stepIndex: number;
    readonly currentStep?: GoapStep;
    readonly lastFailure?: 'failed' | 'conditions-changed';
}

export interface GoapController<Fact extends string = string> {
    setGoal(entity: Entity, goal: GoapGoal<Fact>): void;
    requestReplan(entity: Entity): boolean;
    snapshot(entity: Entity): GoapAgentSnapshot | undefined;
    removeAgent(entity: Entity): boolean;
    /** Reports a terminal result from a previously issued ticket. */
    reportStep(step: GoapStep, result: Exclude<GoapStepResult, 'running'>): boolean;
    dispose(): void;
}

interface Execution {
    readonly ticket: GoapStep;
    readonly action: GoapAction;
    result: Exclude<GoapStepResult, 'running'> | undefined;
}

interface PendingSearch {
    readonly start: number;
    readonly goalRevision: number;
    readonly planner: GoapSearch;
}

interface Agent {
    readonly entity: Entity;
    readonly gid: EntityGID;
    goalId: string;
    goalRevision: number;
    goal: GoapCondition;
    status: GoapAgentSnapshot['status'];
    lastFailure: GoapAgentSnapshot['lastFailure'];
    plan: GoapPlan | undefined;
    stepIndex: number;
    execution: Execution | undefined;
    search: PendingSearch | undefined;
    removalReason: 'agent-removed' | 'disposed' | undefined;
}

/** Installs a world-owned GOAP controller before the world initializes. */
export function createGoap<Fact extends string>(
    world: World,
    domain: GoapDomain<Fact>,
    options: GoapControllerOptions,
): GoapController<Fact> {
    const tickBudget = options.maxExpansionsPerTick ?? 32;
    const requestBudget = options.maxExpansionsPerRequest ?? 4096;

    validateBudget(tickBudget);
    validateBudget(requestBudget);

    const agents = new Map<Entity, Agent>();
    const pending = new Set<Agent>();
    const actions = new Map(
        domain.actions.map((action) => {
            return [action.id, action] as const;
        }),
    );
    let callbackDepth = 0;
    let nextGoalRevision = 0;
    let nextExecutionId = 0;
    let disposed = false;

    const AgentMarker = component<{ agent: Agent | undefined }>(
        () => {
            return { agent: undefined };
        },
        {
            name: 'goap.agent',
            // Copied entities get independent lifetimes and must set their own goal.
            clone: () => {
                return { agent: undefined };
            },
            onDelete({ agent }) {
                if (agent && agents.get(agent.entity) === agent) {
                    detach(agent, agent.removalReason ?? 'entity-removed');
                }
            },
        },
    );

    world.types.component(AgentMarker);
    world.systems.addUpdate(
        { name: 'goap', update, destroy: dispose },
        options.order ?? 0,
    );

    function invoke<T>(callback: () => T): T {
        callbackDepth++;

        try {
            return callback();
        } finally {
            callbackDepth--;
        }
    }

    function assertOutsideCallbacks(): void {
        if (callbackDepth > 0) {
            throw new Error('GOAP agent changes cannot run inside a GOAP callback.');
        }
    }

    function isCurrent(agent: Agent): boolean {
        return (
            agents.get(agent.entity) === agent &&
            world.resolve(agent.gid) === agent.entity
        );
    }

    function readFacts(entity: Entity): number {
        const facts = invoke(() => {
            return options.readFacts(entity);
        });

        domain.validateState(facts);

        return facts;
    }

    function cancel(agent: Agent, reason: GoapCancelReason): void {
        const execution = agent.execution;

        agent.execution = undefined;

        if (execution) {
            invoke(() => {
                options.cancel?.(execution.ticket, reason);
            });
        }
    }

    function detach(agent: Agent, reason: GoapCancelReason): void {
        agents.delete(agent.entity);
        pending.delete(agent);
        agent.search = undefined;
        cancel(agent, reason);
    }

    function queue(agent: Agent): void {
        agent.status = 'planning';
        agent.plan = undefined;
        agent.stepIndex = 0;
        agent.search = undefined;
        pending.add(agent);
    }

    function requeue(agent: Agent, reason: GoapCancelReason): void {
        queue(agent);
        cancel(agent, reason);
    }

    function searchFor(agent: Agent): Agent['search'] {
        if (agent.search) {
            return agent.search;
        }

        const start = readFacts(agent.entity);

        if (!isCurrent(agent)) {
            return undefined;
        }

        agent.search = {
            start,
            goalRevision: agent.goalRevision,
            planner: new GoapSearch(
                domain.actions,
                start,
                agent.goal,
                requestBudget,
                options.includeStates ?? false,
            ),
        };

        return agent.search;
    }

    function isApplicable(plan: GoapPlan, facts: number, goal: GoapCondition): boolean {
        let expected = facts;

        for (const id of plan.steps) {
            const action = actions.get(id)!;

            if (!matches(action.requires, expected)) {
                return false;
            }

            expected = applyEffects(action.effects, expected);
        }

        return matches(goal, expected);
    }

    function acceptSearch(
        agent: Agent,
        search: PendingSearch,
        result: GoapPlanResult,
    ): void {
        const facts = readFacts(agent.entity);

        if (!isCurrent(agent) || search.goalRevision !== agent.goalRevision) {
            return;
        }

        pending.delete(agent);
        agent.search = undefined;

        if (result.status !== 'found') {
            if (search.start !== facts) {
                queue(agent);
            } else {
                agent.status = result.status;
            }

            return;
        }

        if (!isApplicable(result, facts, agent.goal)) {
            agent.lastFailure = 'conditions-changed';
            queue(agent);

            return;
        }

        agent.plan = result;
        agent.status = result.steps.length === 0 ? 'succeeded' : 'running';
    }

    function advanceSearches(): void {
        if (pending.size === 0) {
            return;
        }

        let remaining = tickBudget;

        // A terminal result can requeue from newer facts. Retry it next tick.
        const finished = new Set<Agent>();

        while (pending.size > 0) {
            let progressed = false;

            for (const agent of [...pending]) {
                if (finished.has(agent) || !isCurrent(agent)) {
                    continue;
                }

                if (remaining === 0 && tickBudget > 0) {
                    return;
                }

                pending.delete(agent);
                pending.add(agent);

                const search = searchFor(agent);

                if (!search) {
                    continue;
                }

                const slice = search.planner.advance(Math.min(remaining, 1));

                remaining -= slice.expansions;
                progressed ||= slice.expansions > 0;

                if (slice.result) {
                    finished.add(agent);
                    acceptSearch(agent, search, slice.result);
                }
            }

            if (!progressed) {
                break;
            }
        }
    }

    function failStep(agent: Agent, failure: 'failed' | 'conditions-changed'): void {
        agent.lastFailure = failure;
        requeue(agent, failure === 'failed' ? 'step-failed' : failure);
    }

    function applyResult(
        agent: Agent,
        execution: Execution,
        result: GoapStepResult,
    ): void {
        if (!isCurrent(agent) || agent.execution !== execution) {
            return;
        }

        if (result === 'failed') {
            failStep(agent, result);
        } else if (result === 'succeeded') {
            execution.result = result;

            const facts = readFacts(agent.entity);

            if (!isCurrent(agent)) {
                return;
            }

            if (!matches(execution.action.effects, facts)) {
                failStep(agent, 'conditions-changed');

                return;
            }

            agent.execution = undefined;
            agent.stepIndex++;

            if (matches(agent.goal, facts)) {
                agent.status = 'succeeded';
            } else if (agent.stepIndex === agent.plan!.steps.length) {
                failStep(agent, 'conditions-changed');
            }
        }
    }

    function runStepCallback(
        agent: Agent,
        execution: Execution,
        callback: () => GoapStepResult,
    ): void {
        let result: GoapStepResult;

        try {
            result = invoke(callback);
        } catch (error) {
            if (isCurrent(agent)) {
                try {
                    failStep(agent, 'failed');
                } catch (cleanup) {
                    throw new AggregateError(
                        [error, cleanup],
                        'GOAP step and cleanup failed.',
                    );
                }
            }

            throw error;
        }

        applyResult(agent, execution, execution.result ?? result);
    }

    function execute(agent: Agent, dt: number): void {
        const execution = agent.execution;

        if (execution) {
            if (execution.result) {
                applyResult(agent, execution, execution.result);
            } else if (options.update) {
                const advance = options.update;

                runStepCallback(agent, execution, () => {
                    return advance(execution.ticket, dt);
                });
            }

            return;
        }

        const facts = readFacts(agent.entity);

        if (!isCurrent(agent)) {
            return;
        }

        if (matches(agent.goal, facts)) {
            agent.status = 'succeeded';

            return;
        }

        const id = agent.plan!.steps[agent.stepIndex]!;
        const action = actions.get(id)!;

        if (!matches(action.requires, facts)) {
            failStep(agent, 'conditions-changed');

            return;
        }

        const ticket: GoapStep = Object.freeze({
            entity: agent.entity,
            gid: agent.gid,
            goalId: agent.goalId,
            goalRevision: agent.goalRevision,
            actionId: id,
            stepIndex: agent.stepIndex,
            executionId: ++nextExecutionId,
        });
        const next = { ticket, action, result: undefined };

        agent.execution = next;
        runStepCallback(agent, next, () => {
            return options.start(ticket);
        });
    }

    function update(dt: number): void {
        if (disposed) {
            return;
        }

        advanceSearches();

        for (const agent of agents.values()) {
            if (agent.status === 'running' && isCurrent(agent)) {
                execute(agent, dt);
            }
        }
    }

    function remove(agent: Agent, reason: 'agent-removed' | 'disposed'): void {
        if (world.resolve(agent.gid) === agent.entity) {
            agent.removalReason = reason;

            try {
                agent.entity.delete(AgentMarker);
            } finally {
                agent.removalReason = undefined;
            }
        } else {
            detach(agent, reason);
        }
    }

    function dispose(): void {
        if (disposed) {
            return;
        }

        assertOutsideCallbacks();
        disposed = true;

        const errors: unknown[] = [];

        for (const agent of agents.values()) {
            try {
                remove(agent, 'disposed');
            } catch (error) {
                errors.push(error);
            }
        }

        if (errors.length > 0) {
            throw new AggregateError(errors, 'GOAP cleanup failed.');
        }
    }

    return {
        setGoal(entity, goal): void {
            assertOutsideCallbacks();

            if (disposed || world.resolve(entity.gid) !== entity) {
                throw new Error('GOAP requires a live entity from the installed world.');
            }

            const condition = domain.condition(goal.facts);
            const revision = ++nextGoalRevision;
            const current = agents.get(entity);

            if (current) {
                current.goalId = goal.id;
                current.goalRevision = revision;
                current.goal = condition;
                current.lastFailure = undefined;
                requeue(current, 'goal-changed');

                return;
            }

            const agent: Agent = {
                entity,
                gid: entity.gid,
                goalId: goal.id,
                goalRevision: revision,
                goal: condition,
                status: 'planning',
                lastFailure: undefined,
                plan: undefined,
                stepIndex: 0,
                execution: undefined,
                search: undefined,
                removalReason: undefined,
            };

            entity.ensure(AgentMarker)
                .ref(AgentMarker).agent = agent;
            agents.set(entity, agent);
            queue(agent);
        },
        requestReplan(entity): boolean {
            assertOutsideCallbacks();

            const agent = agents.get(entity);

            if (!agent || !isCurrent(agent)) {
                return false;
            }

            requeue(agent, 'replan-requested');

            return true;
        },
        snapshot(entity): GoapAgentSnapshot | undefined {
            const agent = agents.get(entity);

            if (!agent || !isCurrent(agent)) {
                return undefined;
            }

            return Object.freeze({
                goalId: agent.goalId,
                goalRevision: agent.goalRevision,
                status: agent.status,
                stepIndex: agent.stepIndex,
                ...(agent.plan ? { plan: agent.plan } : {}),
                ...(agent.execution ? { currentStep: agent.execution.ticket } : {}),
                ...(agent.lastFailure ? { lastFailure: agent.lastFailure } : {}),
            });
        },
        removeAgent(entity): boolean {
            assertOutsideCallbacks();

            const agent = agents.get(entity);

            if (!agent) {
                return false;
            }

            remove(agent, 'agent-removed');

            return true;
        },
        reportStep(step, result): boolean {
            const agent = agents.get(step.entity);
            const execution = agent?.execution;

            if (
                !agent ||
                !execution ||
                !isCurrent(agent) ||
                execution.ticket !== step ||
                agent.goalRevision !== step.goalRevision ||
                execution.result ||
                (result !== 'succeeded' && result !== 'failed')
            ) {
                return false;
            }

            execution.result = result;

            return true;
        },
        dispose,
    };
}
