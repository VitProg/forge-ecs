/** A partial assignment of named boolean facts. */
export type GoapFacts<Fact extends string = string> = Readonly<
    Partial<Record<Fact, boolean>>
>;

export interface GoapActionDefinition<Fact extends string = string> {
    readonly id: string;
    readonly cost: number;
    readonly requires?: GoapFacts<Fact>;
    readonly effects?: GoapFacts<Fact>;
}

export interface GoapCondition {
    readonly trueMask: number;
    readonly falseMask: number;
}

export interface GoapAction {
    readonly id: string;
    readonly cost: number;
    readonly requires: GoapCondition;
    readonly effects: GoapCondition;
}

export interface GoapDomain<Fact extends string = string> {
    readonly facts: readonly Fact[];
    readonly actions: readonly GoapAction[];
    /** Encodes a full state. Omitted facts are false. */
    encode(facts: GoapFacts<Fact>): number;
    /** Compiles a partial assignment. Omitted facts impose no condition. */
    condition(facts: GoapFacts<Fact>): GoapCondition;
    /** Validates an unsigned state containing only facts from this domain. */
    validateState(state: number): void;
}

/** Compiles and copies a domain, preserving action declaration order. */
export function defineGoapDomain<const Fact extends string>(definition: {
    readonly facts: readonly Fact[];
    readonly actions: readonly GoapActionDefinition<NoInfer<Fact>>[];
}): GoapDomain<Fact> {
    if (definition.facts.length > 32) {
        throw new RangeError('GOAP supports at most 32 facts.');
    }

    const bits = new Map<string, number>();

    for (const fact of definition.facts) {
        if (typeof fact !== 'string' || fact.length === 0 || bits.has(fact)) {
            throw new Error(`Invalid or duplicate GOAP fact: ${fact}`);
        }

        bits.set(fact, (1 << bits.size) >>> 0);
    }

    const validMask = (2 ** bits.size - 1) >>> 0;
    const ids = new Set<string>();

    function condition(values?: GoapFacts<Fact>): GoapCondition {
        let trueMask = 0;
        let falseMask = 0;

        for (const [fact, value] of Object.entries(values ?? {})) {
            const bit = bits.get(fact);

            if (bit === undefined) {
                throw new Error(`Unknown GOAP fact: ${fact}`);
            }

            if (typeof value !== 'boolean') {
                throw new TypeError(`GOAP fact must be boolean: ${fact}`);
            }

            if (value) {
                trueMask |= bit;
            } else {
                falseMask |= bit;
            }
        }

        if ((trueMask & falseMask) !== 0) {
            throw new Error('Conflicting GOAP fact masks.');
        }

        return Object.freeze({ trueMask: trueMask >>> 0, falseMask: falseMask >>> 0 });
    }

    const actions = definition.actions.map((action) => {
        if (
            typeof action.id !== 'string' ||
            action.id.length === 0 ||
            ids.has(action.id)
        ) {
            throw new Error(`Invalid or duplicate GOAP action: ${action.id}`);
        }

        if (!Number.isFinite(action.cost) || action.cost < 0) {
            throw new RangeError(`Invalid GOAP action cost: ${action.id}`);
        }

        ids.add(action.id);

        return Object.freeze({
            id: action.id,
            cost: action.cost,
            requires: condition(action.requires),
            effects: condition(action.effects),
        });
    });

    return Object.freeze({
        facts: Object.freeze([...definition.facts]),
        actions: Object.freeze(actions),
        encode(values: GoapFacts<Fact>): number {
            return condition(values).trueMask;
        },
        condition,
        validateState(state: number): void {
            if (state !== state >>> 0 || (state & ~validMask) !== 0) {
                throw new RangeError('Invalid GOAP state mask.');
            }
        },
    });
}

export function matches(condition: GoapCondition, state: number): boolean {
    return (
        (state & condition.trueMask) >>> 0 === condition.trueMask &&
        (state & condition.falseMask) === 0
    );
}

export function applyEffects(effects: GoapCondition, state: number): number {
    return ((state | effects.trueMask) & ~effects.falseMask) >>> 0;
}
