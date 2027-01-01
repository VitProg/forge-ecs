import type { GoapGoal, GoapStep } from '@forge-ecs/goap';
import { defineGoapDomain, planGoap } from '@forge-ecs/goap/planner';

const domain = defineGoapDomain({
    facts: ['ready'],
    actions: [{ id: 'start', cost: 2, effects: { ready: true } }],
});

const goal: GoapGoal<'ready'> = { id: 'ready', facts: { ready: true } };

planGoap(domain, domain.encode({}), goal.facts);

// @ts-expect-error The goal cannot introduce a new fact.
planGoap(domain, 0, { unknown: true });

// @ts-expect-error The state cannot introduce a new fact.
domain.encode({ unknown: false });

defineGoapDomain({
    facts: ['ready'],
    // @ts-expect-error The action cannot introduce a new fact.
    actions: [{ id: 'start', cost: 2, effects: { unknown: true } }],
});

export function readTicket(step: GoapStep): string {
    // @ts-expect-error Tickets are read-only.
    step.actionId = 'other';

    return step.actionId;
}
