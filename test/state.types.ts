import { CoreState, state } from '../src/state.js';
import type { StateHost } from '../src/state.js';

declare const host: StateHost;

const Player = state({
    stableId: 'types.player.object',
    sections: {
        Health: 1,
        Coins: 2,
    } as const,
    createData() {
        return {
            health: 100,
            coins: 0,
            title: 'Pilot',
        };
    },
    createContext() {
        return {
            calls: 0,
        };
    },
    actions(context) {
        return {
            damage(amount: number) {
                context.runtime.calls++;
                context.patch({ health: Math.max(0, context.read().health - amount) }, [
                    'Health',
                ]);
            },
            earn(amount: number) {
                context.patch({ coins: context.read().coins + amount }, ['Coins']);
            },
            checkTypes() {
                // @ts-expect-error Data field names are exact.
                context.patch({ healt: 10 });
                // @ts-expect-error Patch values follow the inferred data shape.
                context.patch({ health: 'ten' });
                // @ts-expect-error Field values retain the selected property's type.
                context.set('coins', 'one');
                // @ts-expect-error Approximate setters accept only numeric fields.
                context.setApprox('title', 'Captain');
                // @ts-expect-error Dirty section names are inferred from the definition.
                context.markChanged('Heath');
                // @ts-expect-error Section-specific patch names are inferred.
                context.patch({ health: 10 }, ['Coin']);
            },
        };
    },
});

const runtime = new CoreState(host);
const player = runtime.register(Player);
const data: Readonly<{ health: number; coins: number; title: string }> = player.read();
const actionResult: void = player.actions.damage(10);
const calls: void = runtime.get(Player).actions.damage(1);

player.patch({ health: 75 }, ['Health']);
player.set('coins', 4, ['Coins']);
player.setApprox('health', 74.95, 0.1, ['Health']);
player.markChanged('Health');

// @ts-expect-error Read views do not allow top-level writes.
player.read().health = 5;
// @ts-expect-error Patch cannot add unknown keys.
player.patch({ score: 1 });
// @ts-expect-error Approximate updates cannot target text fields.
player.setApprox('title', 'Pilot');
// @ts-expect-error State factories require stable IDs.
state({
    createData() {
        return { value: 1 };
    },
});
// @ts-expect-error Unregistered section labels fail type checking.
player.markChanged('CoinsCount');

const Store = state({
    stableId: 'types.store.runtime',
    sections: {
        Revision: 1,
    } as const,
    createData() {
        return {
            revision: 0,
        };
    },
    createContext() {
        return {
            pending: new Set<number>(),
        };
    },
    actions(context) {
        return {
            touch(index: number) {
                context.runtime.pending.add(index);
                context.set('revision', context.read().revision + 1, ['Revision']);
            },
        };
    },
    captureDetailedChanges(context) {
        const captured: Set<number> = context.runtime.pending;

        return {
            send() {
                captured.clear();
            },
            clear() {
                captured.clear();
            },
            restore() {
                context.runtime.pending = new Set(captured);
            },
        };
    },
});

const store = runtime.register(Store);

store.actions.touch(2);
const pendingCount: number = store.read().revision;

void data;
void actionResult;
void calls;
void pendingCount;
