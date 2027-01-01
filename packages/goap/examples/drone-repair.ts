import { defineGoapDomain, planGoap } from '@forge-ecs/goap/planner';

const domain = defineGoapDomain({
    facts: ['hasKit', 'hasClearance', 'atReactor', 'reactorOnline'],
    actions: [
        { id: 'getKit', cost: 1, effects: { hasKit: true } },
        { id: 'crossBay', cost: 1, effects: { atReactor: true } },
        { id: 'visitDock', cost: 2, effects: { atReactor: false, hasClearance: true } },
        {
            id: 'repairReactor',
            cost: 2,
            requires: { atReactor: true, hasKit: true, hasClearance: true },
            effects: { reactorOnline: true },
        },
    ],
});

const result = planGoap(domain, domain.encode({}), { reactorOnline: true });

if (result.status !== 'found' || result.cost !== 6) {
    throw new Error('Expected the drone to repair the reactor for a cost of 6.');
}

console.log(`Drone repair: ${result.steps.join(' → ')} (cost ${result.cost})`);
