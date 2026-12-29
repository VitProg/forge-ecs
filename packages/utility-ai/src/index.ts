import { component } from '@forge-ecs/core';
import type { Entity, World } from '@forge-ecs/core';

export interface UtilityContext {
    readonly entity: Entity;
    readonly world: World;
    readonly dtSeconds: number;
    readonly nowSeconds: number;
}

interface UtilityActionCallbacks<TState extends object> {
    enter?(context: UtilityContext, state: TState): void;
    update?(context: UtilityContext, state: TState): void;
    exit?(context: UtilityContext, state: TState): void;
}

interface UtilityActionBaseOptions {
    readonly name?: string;
    readonly score: (context: UtilityContext) => number;
    readonly baseBias?: number;
    readonly additiveBias?: number;
    readonly minActiveSeconds?: number;
    readonly cooldownSeconds?: number;
}

export type UtilityActionOptions<TState extends object = Record<never, never>> =
    UtilityActionBaseOptions &
        UtilityActionCallbacks<TState> &
        (keyof TState extends never
            ? { createState?(): TState }
            : { createState(): TState });

export type UtilityAction<TState extends object = Record<never, never>> =
    UtilityActionOptions<TState> & {
        readonly kind: 'utility-action';
        readonly key: symbol;
    };

export function defineUtilityAction<TState extends object = Record<never, never>>(
    options: UtilityActionOptions<TState>,
): UtilityAction<TState> {
    if (typeof options.score !== 'function') {
        throw new TypeError('Utility action score must be a function.');
    }

    return Object.freeze({
        ...options,
        kind: 'utility-action' as const,
        key: Symbol(options.name),
    }) as UtilityAction<TState>;
}

export interface UtilityChannelOptions<
    TActions extends readonly UtilityAction[] = readonly UtilityAction[],
> {
    readonly name?: string;
    readonly actions: TActions;
    readonly thinkIntervalSeconds?: number;
    readonly switchThreshold?: number;
}

export interface UtilityChannel<
    TActions extends readonly UtilityAction[] = readonly UtilityAction[],
> extends UtilityChannelOptions<TActions> {
    readonly kind: 'utility-channel';
    readonly key: symbol;
}

export function defineUtilityChannel<const TActions extends readonly UtilityAction[]>(
    options: UtilityChannelOptions<TActions>,
): UtilityChannel<TActions> {
    const seen = new Set<symbol>();

    for (const action of options.actions) {
        if (seen.has(action.key)) {
            throw new Error('A utility channel cannot register an action twice.');
        }

        seen.add(action.key);
    }

    return Object.freeze({
        ...options,
        actions: Object.freeze([...options.actions]) as unknown as TActions,
        kind: 'utility-channel' as const,
        key: Symbol(options.name),
    });
}

export interface UtilityDomainOptions<
    TChannels extends readonly UtilityChannel[] = readonly UtilityChannel[],
> {
    readonly name?: string;
    readonly channels: TChannels;
}

export interface UtilityDomain<
    TChannels extends readonly UtilityChannel[] = readonly UtilityChannel[],
> extends UtilityDomainOptions<TChannels> {
    readonly kind: 'utility-domain';
    readonly key: symbol;
}

export function defineUtilityDomain<const TChannels extends readonly UtilityChannel[]>(
    options: UtilityDomainOptions<TChannels>,
): UtilityDomain<TChannels> {
    const seen = new Set<symbol>();

    for (const channel of options.channels) {
        if (seen.has(channel.key)) {
            throw new Error('A utility domain cannot register a channel twice.');
        }

        seen.add(channel.key);
    }

    return Object.freeze({
        ...options,
        channels: Object.freeze([...options.channels]) as unknown as TChannels,
        kind: 'utility-domain' as const,
        key: Symbol(options.name),
    });
}

interface ActionRun {
    readonly action: UtilityAction;
    state: object;
    score: number;
    enteredAt: number;
    lastExited: UtilityAction | undefined;
    cooldownUntil: number;
}

interface ChannelRun {
    readonly channel: UtilityChannel;
    current: ActionRun | undefined;
    requested: UtilityAction | undefined;
    score: number;
    nextThinkAt: number;
    paused: boolean;
    requestedNow: boolean;
    pendingRequest: boolean;
    readonly cooldowns: Map<UtilityAction, number>;
}

interface AgentRun {
    readonly gid: Entity['gid'];
    readonly channels: Map<symbol, ChannelRun>;
}

interface UtilityAgentComponent {
    readonly owner: symbol;
    readonly agent: AgentRun;
}

export interface UtilityActionSnapshot {
    readonly action: UtilityAction;
    readonly score: number;
    readonly enteredAt: number;
    readonly cooldownUntil: number;
}

export interface UtilityChannelSnapshot {
    readonly channel: UtilityChannel;
    readonly active?: UtilityActionSnapshot;
    readonly requested?: UtilityAction;
    readonly score: number;
    readonly paused: boolean;
    readonly nextThinkAt: number;
}

export interface UtilityAgentSnapshot {
    readonly entity: Entity;
    readonly channels: readonly UtilityChannelSnapshot[];
}

export interface UtilityAiController<
    TChannels extends readonly UtilityChannel[] = readonly UtilityChannel[],
> {
    add(entity: Entity): void;
    request(entity: Entity, channel?: TChannels[number]): void;
    pause(entity: Entity, channel?: TChannels[number]): void;
    resume(entity: Entity, channel?: TChannels[number]): void;
    remove(entity: Entity): void;
    getSnapshot(entity: Entity): UtilityAgentSnapshot | undefined;
    dispose(): void;
}

/** Installs a typed, world-owned utility AI system before the world initializes. */
export function createUtilityAI<const TChannels extends readonly UtilityChannel[]>(
    world: World,
    domain: UtilityDomain<TChannels>,
    order = 0,
): UtilityAiController<TChannels> {
    const owner = Symbol('utility-ai-runtime');
    const AgentComponent = component<UtilityAgentComponent>(
        () => {
            throw new Error('Utility agent state must be initialized explicitly.');
        },
        { name: domain.name ? `${domain.name}.agent-state` : 'utility-ai.agent-state' },
    );

    world.types.component(AgentComponent);

    const agents = new Map<number, AgentRun>();
    let disposed = false;
    let executing = false;
    let lifecycleDepth = 0;

    const invokeLifecycle = (callback: () => void): void => {
        lifecycleDepth++;

        try {
            callback();
        } finally {
            lifecycleDepth--;
        }
    };
    let nowSeconds = 0;

    const contextFor = (entity: Entity, dtSeconds: number): UtilityContext => {
        return {
            entity,
            world,
            dtSeconds,
            nowSeconds,
        };
    };

    const resolveAgent = (entity: Entity): AgentRun | undefined => {
        if (!entity.isAlive || !entity.has(AgentComponent)) {
            return undefined;
        }

        const componentValue = entity.ref(AgentComponent);
        const registeredAgent = agents.get(entity.id);

        if (
            componentValue.owner !== owner ||
            componentValue.agent !== registeredAgent ||
            registeredAgent?.gid !== entity.gid ||
            world.resolve(entity.gid) !== entity
        ) {
            return undefined;
        }

        return registeredAgent;
    };

    const clearChannel = (entity: Entity, run: ChannelRun, dtSeconds: number): void => {
        if (run.current) {
            const active = run.current;

            run.current = undefined;
            invokeLifecycle(() => {
                active.action.exit?.(contextFor(entity, dtSeconds), active.state);
            });
        }

        run.requested = undefined;
    };

    const system = {
        update(dtSeconds: number): void {
            if (disposed) {
                return;
            }

            if (executing) {
                throw new Error('Utility AI update cannot be re-entered.');
            }

            const dt = Number.isFinite(dtSeconds) && dtSeconds > 0 ? dtSeconds : 0;

            nowSeconds += dt;
            executing = true;

            try {
                const activeRuns: Array<{
                    entity: Entity;
                    agent: AgentRun;
                    run: ChannelRun;
                }> = [];

                for (const [id, agent] of agents) {
                    const entity = world.resolve(agent.gid);

                    if (!entity) {
                        agents.delete(id);
                        continue;
                    }

                    if (resolveAgent(entity) !== agent) {
                        agents.delete(id);
                        continue;
                    }

                    for (const run of agent.channels.values()) {
                        if (run.paused) {
                            continue;
                        }

                        activeRuns.push({ entity, agent, run });
                    }
                }

                for (const item of activeRuns) {
                    if (item.run.pendingRequest) {
                        item.run.pendingRequest = false;
                        item.run.requestedNow = true;
                    }
                }

                for (const item of activeRuns) {
                    if (resolveAgent(item.entity) !== item.agent) {
                        continue;
                    }

                    const interval = Math.max(
                        0,
                        item.run.channel.thinkIntervalSeconds ?? 0,
                    );

                    if (item.run.requestedNow || nowSeconds >= item.run.nextThinkAt) {
                        evaluate(item.entity, item.run, dt);
                        item.run.requestedNow = false;
                        item.run.nextThinkAt = nowSeconds + interval;
                    }
                }

                for (const item of activeRuns) {
                    if (item.entity.isAlive && resolveAgent(item.entity) === item.agent) {
                        applyRequested(item.entity, item.run, dt);
                    }
                }

                for (const item of activeRuns) {
                    if (
                        !item.entity.isAlive ||
                        resolveAgent(item.entity) !== item.agent ||
                        !item.run.current
                    ) {
                        continue;
                    }

                    const current = item.run.current;

                    invokeLifecycle(() => {
                        current.action.update?.(
                            contextFor(item.entity, dt),
                            current.state,
                        );
                    });
                }
            } finally {
                executing = false;
            }
        },
        destroy(): void {
            if (executing || lifecycleDepth > 0) {
                throw new Error(
                    'Utility AI cannot be disposed during an update or action callback.',
                );
            }

            executing = true;

            try {
                for (const agent of agents.values()) {
                    const entity = world.resolve(agent.gid);

                    if (entity && resolveAgent(entity) === agent) {
                        for (const run of agent.channels.values()) {
                            clearChannel(entity, run, 0);
                        }

                        if (entity.has(AgentComponent)) {
                            const value = entity.ref(AgentComponent);

                            if (value.owner === owner && value.agent === agent) {
                                entity.delete(AgentComponent);
                            }
                        }
                    }
                }

                agents.clear();
                disposed = true;
            } finally {
                executing = false;
            }
        },
    };

    const evaluate = (entity: Entity, run: ChannelRun, dtSeconds: number): void => {
        const context = contextFor(entity, dtSeconds);
        const current = run.current;

        if (
            current &&
            nowSeconds < current.enteredAt + (current.action.minActiveSeconds ?? 0)
        ) {
            run.requested = current.action;
            run.score = current.score;

            return;
        }

        let bestAction: UtilityAction | undefined;
        let bestScore = Number.NEGATIVE_INFINITY;

        for (const action of run.channel.actions) {
            if ((run.cooldowns.get(action) ?? 0) > nowSeconds) {
                continue;
            }

            const rawScore = action.score(context);

            if (!Number.isFinite(rawScore)) {
                continue;
            }

            const score = rawScore * (action.baseBias ?? 1) + (action.additiveBias ?? 0);

            if (current?.action === action) {
                current.score = score;
            }

            if (!bestAction || score > bestScore) {
                bestAction = action;
                bestScore = score;
            }
        }

        if (!bestAction) {
            run.requested = undefined;

            return;
        }

        const currentScore = current?.score ?? Number.NEGATIVE_INFINITY;
        const threshold = run.channel.switchThreshold ?? 0;

        if (
            current &&
            bestAction !== current.action &&
            bestScore <= currentScore + threshold
        ) {
            run.requested = current.action;
            run.score = currentScore;

            return;
        }

        run.requested = bestAction;
        run.score = bestScore;
    };

    const applyRequested = (entity: Entity, run: ChannelRun, dtSeconds: number): void => {
        const requested = run.requested;

        if (!requested || requested === run.current?.action) {
            run.requested = undefined;

            return;
        }

        const current = run.current;

        if (current) {
            if (nowSeconds < current.enteredAt + (current.action.minActiveSeconds ?? 0)) {
                return;
            }

            run.current = undefined;
            const cooldownUntil =
                nowSeconds + Math.max(0, current.action.cooldownSeconds ?? 0);

            run.cooldowns.set(current.action, cooldownUntil);
            invokeLifecycle(() => {
                current.action.exit?.(contextFor(entity, dtSeconds), current.state);
            });
        }

        if ((run.cooldowns.get(requested) ?? 0) > nowSeconds) {
            run.requested = undefined;

            return;
        }

        const state = requested.createState?.() ?? {};

        invokeLifecycle(() => {
            requested.enter?.(contextFor(entity, dtSeconds), state);
        });
        run.current = {
            action: requested,
            state,
            score: run.score,
            enteredAt: nowSeconds,
            lastExited: undefined,
            cooldownUntil: run.cooldowns.get(requested) ?? 0,
        };
        run.requested = undefined;
    };

    world.systems.addUpdate(system, order);

    const controller: UtilityAiController<TChannels> = {
        add(entity): void {
            assertUsable(entity);
            assertNotExecuting('add');

            if (resolveAgent(entity)) {
                throw new Error('Entity already has a utility AI agent in this runtime.');
            }

            const channelRuns = new Map<symbol, ChannelRun>();

            for (const channel of domain.channels) {
                channelRuns.set(channel.key, {
                    channel,
                    current: undefined,
                    requested: undefined,
                    score: Number.NEGATIVE_INFINITY,
                    nextThinkAt: nowSeconds,
                    paused: false,
                    requestedNow: false,
                    pendingRequest: false,
                    cooldowns: new Map(),
                });
            }

            const agent: AgentRun = {
                gid: entity.gid,
                channels: channelRuns,
            };

            entity.set(AgentComponent, { owner, agent });
            agents.set(entity.id, agent);
        },
        request(entity, channel): void {
            const agent = requireAgent(entity);
            const defer = executing || lifecycleDepth > 0;

            if (channel) {
                const run = agent.channels.get(channel.key);

                if (!run) {
                    throw new Error('Channel is not part of this utility AI domain.');
                }

                if (defer) {
                    run.pendingRequest = true;
                } else {
                    run.requestedNow = true;
                }

                return;
            }

            for (const run of agent.channels.values()) {
                if (defer) {
                    run.pendingRequest = true;
                } else {
                    run.requestedNow = true;
                }
            }
        },
        pause(entity, channel): void {
            assertNotExecuting('pause');
            setPaused(requireAgent(entity), channel, true);
        },
        resume(entity, channel): void {
            assertNotExecuting('resume');
            setPaused(requireAgent(entity), channel, false);
        },
        remove(entity): void {
            assertNotExecuting('remove');
            const agent = resolveAgent(entity);

            if (!agent) {
                return;
            }

            for (const run of agent.channels.values()) {
                clearChannel(entity, run, 0);
            }

            agents.delete(entity.id);
            entity.delete(AgentComponent);
        },
        getSnapshot(entity): UtilityAgentSnapshot | undefined {
            const agent = resolveAgent(entity);

            if (!agent) {
                return undefined;
            }

            const channels = [...agent.channels.values()].map((run) => {
                const active = run.current
                    ? Object.freeze({
                          action: run.current.action,
                          score: run.current.score,
                          enteredAt: run.current.enteredAt,
                          cooldownUntil: run.current.cooldownUntil,
                      })
                    : undefined;

                return Object.freeze({
                    channel: run.channel,
                    ...(active ? { active } : {}),
                    ...(run.requested ? { requested: run.requested } : {}),
                    score: run.score,
                    paused: run.paused,
                    nextThinkAt: run.nextThinkAt,
                });
            });

            return Object.freeze({
                entity,
                channels: Object.freeze(channels),
            });
        },
        dispose(): void {
            if (disposed) {
                return;
            }

            for (const agent of agents.values()) {
                const entity = world.resolve(agent.gid);

                if (!entity) {
                    continue;
                }

                for (const run of agent.channels.values()) {
                    clearChannel(entity, run, 0);
                }

                if (entity.has(AgentComponent)) {
                    const value = entity.ref(AgentComponent);

                    if (value.owner === owner && value.agent === agent) {
                        entity.delete(AgentComponent);
                    }
                }
            }

            agents.clear();
            disposed = true;
        },
    };

    function assertUsable(entity: Entity): void {
        if (disposed) {
            throw new Error('Utility AI runtime disposed.');
        }

        if (!entity.isAlive || world.resolve(entity.gid) !== entity) {
            throw new Error('Utility AI entity must be alive in the installed world.');
        }
    }

    function assertNotExecuting(operation: string): void {
        if (executing || lifecycleDepth > 0) {
            throw new Error(
                `Utility AI ${operation} cannot run during an update or action callback.`,
            );
        }
    }

    function requireAgent(entity: Entity): AgentRun {
        assertUsable(entity);
        const agent = resolveAgent(entity);

        if (!agent) {
            throw new Error('Entity is not registered as a utility AI agent.');
        }

        return agent;
    }

    function setPaused(
        agent: AgentRun,
        channel: UtilityChannel | undefined,
        paused: boolean,
    ): void {
        if (channel) {
            const run = agent.channels.get(channel.key);

            if (!run) {
                throw new Error('Channel is not part of this utility AI domain.');
            }

            run.paused = paused;

            return;
        }

        for (const run of agent.channels.values()) {
            run.paused = paused;
        }
    }

    return controller;
}
