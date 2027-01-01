import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineGoapDomain, planGoap } from '@forge-ecs/goap/planner';

test('rejects invalid domain definitions and state masks', () => {
    assert.throws(() => {
        return defineGoapDomain({ facts: Array(33), actions: [] });
    }, /32/);
    assert.throws(() => {
        return defineGoapDomain({ facts: ['a', 'a'], actions: [] });
    }, /duplicate/);

    const facts = ['a'];
    const action = { id: 'ready', cost: 1, effects: { a: true } };

    assert.throws(() => {
        return defineGoapDomain({ facts, actions: [action, action] });
    }, /duplicate/);
    assert.throws(() => {
        return defineGoapDomain({
            facts,
            actions: [{ ...action, requires: { b: false } }],
        });
    }, /Unknown/);
    assert.throws(() => {
        return defineGoapDomain({ facts, actions: [{ ...action, effects: { a: 1 } }] });
    }, /boolean/);

    for (const cost of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
        assert.throws(() => {
            return defineGoapDomain({ facts, actions: [{ ...action, cost }] });
        }, /cost/);
    }

    const domain = defineGoapDomain({ facts, actions: [action] });

    action.effects.a = false;
    assert.deepEqual(planGoap(domain, 0, { a: true }), {
        status: 'found',
        cost: 1,
        steps: ['ready'],
    });
    assert.throws(() => {
        return planGoap(domain, 2, { a: true });
    }, /mask/);
    assert.throws(() => {
        return planGoap(domain, 0, { b: true });
    }, /Unknown/);
    assert.throws(() => {
        return planGoap(domain, 0, { a: true }, { maxExpansions: 1.5 });
    }, /budget/);
});

test('keeps the cheapest route, ignores an outdated queue entry, and uses stable ties', () => {
    const domain = defineGoapDomain({
        facts: ['kit', 'coupon', 'fixed', 'impossible'],
        actions: [
            { id: 'buy', cost: 10, effects: { kit: true } },
            { id: 'coupon', cost: 2, effects: { coupon: true } },
            {
                id: 'redeem',
                cost: 1,
                requires: { coupon: true },
                effects: { coupon: false, kit: true },
            },
            {
                id: 'repair-a',
                cost: 1,
                requires: { kit: true },
                effects: { fixed: true },
            },
            {
                id: 'repair-b',
                cost: 1,
                requires: { kit: true },
                effects: { fixed: true },
            },
        ],
    });

    assert.deepEqual(planGoap(domain, 0, { fixed: true }, { includeStates: true }), {
        status: 'found',
        cost: 4,
        steps: ['coupon', 'redeem', 'repair-a'],
        states: [0, 2, 1, 5],
    });
    assert.equal(
        planGoap(domain, 0, { impossible: true }, { maxExpansions: 6 }).status,
        'unreachable',
    );
});

test('normalizes the sign bit in true and false masks, effects, and states', () => {
    const facts = Array.from({ length: 32 }, (_, index) => {
        return `f${index}`;
    });
    const domain = defineGoapDomain({
        facts,
        actions: [
            { id: 'on', cost: 1, requires: { f31: false }, effects: { f31: true } },
            {
                id: 'off',
                cost: 1,
                requires: { f31: true },
                effects: { f31: false, f0: true },
            },
        ],
    });

    assert.equal(domain.encode({ f31: true }), 0x80000000);
    assert.equal(domain.condition({ f31: false }).falseMask, 0x80000000);
    assert.deepEqual(
        planGoap(domain, 0, { f0: true, f31: false }, { includeStates: true }),
        {
            status: 'found',
            cost: 2,
            steps: ['on', 'off'],
            states: [0, 0x80000000, 1],
        },
    );
});

test('visits distinct states reached by the same action', () => {
    const domain = defineGoapDomain({
        facts: ['clearance', 'fixed'],
        actions: [
            {
                id: 'permit',
                cost: 1,
                requires: { fixed: false },
                effects: { clearance: true },
            },
            { id: 'repair', cost: 0, effects: { fixed: true } },
        ],
    });

    assert.deepEqual(planGoap(domain, 0, { clearance: true, fixed: true }), {
        status: 'found',
        cost: 1,
        steps: ['permit', 'repair'],
    });
});

test('zero-cost cycles terminate and budget boundaries distinguish goal and exhaustion', () => {
    const domain = defineGoapDomain({
        facts: ['cycling', 'missing'],
        actions: [
            { id: 'on', cost: 0, effects: { cycling: true } },
            { id: 'off', cost: 0, effects: { cycling: false } },
            { id: 'idle', cost: 0 },
        ],
    });

    assert.deepEqual(planGoap(domain, 0, { cycling: false }, { maxExpansions: 0 }), {
        status: 'found',
        cost: 0,
        steps: [],
    });
    assert.equal(
        planGoap(domain, 0, { cycling: true }, { maxExpansions: 0 }).status,
        'budget-exhausted',
    );
    assert.equal(
        planGoap(domain, 0, { cycling: true }, { maxExpansions: 1 }).status,
        'found',
    );
    assert.equal(
        planGoap(domain, 0, { missing: true }, { maxExpansions: 1 }).status,
        'budget-exhausted',
    );
    assert.equal(
        planGoap(domain, 0, { missing: true }, { maxExpansions: 2 }).status,
        'unreachable',
    );
});

test('matches exhaustive relaxation over small, seeded domains', () => {
    let seed = 1551;

    function random(limit) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;

        return (seed >>> 16) % limit;
    }

    const facts = ['a', 'b', 'c', 'd'];
    const states = Array.from({ length: 16 }, (_, state) => {
        return Object.fromEntries(
            facts.map((key, index) => {
                return [key, Boolean(state & (1 << index))];
            }),
        );
    });

    function assignment() {
        return Object.fromEntries(
            facts.flatMap((fact) => {
                const value = random(3);

                return value === 0 ? [] : [[fact, value === 1]];
            }),
        );
    }

    function matchesAssignment(state, assignment) {
        return (
            Object.entries(assignment)
                .every(([key, value]) => {
                    return state[key] === value;
                })
        );
    }

    for (let trial = 0; trial < 80; trial++) {
        const actions = Array.from({ length: 7 }, (_, index) => {
            return {
                id: `action-${index}`,
                cost: random(5),
                requires: assignment(),
                effects: assignment(),
            };
        });
        const domain = defineGoapDomain({ facts, actions });
        const start = random(states.length);
        const goal = assignment();
        const costs = states.map((_, index) => {
            return index === start ? 0 : Number.POSITIVE_INFINITY;
        });

        for (let pass = 1; pass < states.length; pass++) {
            for (const [index, state] of states.entries()) {
                for (const action of actions) {
                    if (matchesAssignment(state, action.requires)) {
                        const next = { ...state, ...action.effects };
                        const nextIndex = states.findIndex((candidate) => {
                            return matchesAssignment(candidate, next);
                        });

                        costs[nextIndex] = Math.min(
                            costs[nextIndex],
                            costs[index] + action.cost,
                        );
                    }
                }
            }
        }

        const expected = Math.min(
            ...costs.filter((_, index) => {
                return matchesAssignment(states[index], goal);
            }),
        );
        const result = planGoap(domain, start, goal);

        if (Number.isFinite(expected)) {
            assert.equal(result.status, 'found');
            assert.equal(result.cost, expected, `trial ${trial}`);
        } else {
            assert.equal(result.status, 'unreachable', `trial ${trial}`);
        }
    }
});
