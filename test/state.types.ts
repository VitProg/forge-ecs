import { CoreState, state, StateBase } from '../src/state.js';
import type { StateHost } from '../src/state.js';

enum Dirty {
    None = 0,
    Health = 1,
    Name = 2,
    All = 3,
}

class Player extends StateBase<Dirty, { health: number; name: string }> {
    constructor() {
        super({ health: 100, name: 'Player' }, Dirty.All);
    }

    setHealth(value: number): void {
        this.setFieldApprox('health', value, Dirty.Health);
    }

    setName(value: string): void {
        this.setField('name', value, Dirty.Name);
    }

    checkSetters(): void {
        // @ts-expect-error The name must be a key of data.
        this.setField('heath', 10, Dirty.Health);
        // @ts-expect-error The value type is determined by the selected field.
        this.setField('health', '10', Dirty.Health);
        // @ts-expect-error approx is available only for numeric fields.
        this.setFieldApprox('name', 'test', Dirty.Name);
        // @ts-expect-error The dirty section preserves the enum type.
        this.setField('health', 10, 4);
    }
}

class PlayerWithSeed extends StateBase<Dirty, { health: number }> {
    constructor(seed: number) {
        super({ health: seed }, Dirty.Health);
    }
}

declare const host: StateHost;
const core = new CoreState(host);
const descriptor = state(Player, { stableId: 'types.player.constructor' });
const registered: Player = core.register(descriptor);
const fromGet: Player = core.get(descriptor);
const fromTry: Player | undefined = core.tryGet(descriptor);
const factoryDescriptor = state(
    () => {
        return new Player();
    },
    { stableId: 'types.player.factory' },
);
const factoryRegistered: Player = core.register(factoryDescriptor);

registered.setHealth(20);
fromGet.setName('Pilot');
fromTry?.setHealth(10);
factoryRegistered.setName('Factory');
// @ts-expect-error State absence cannot be ignored.
core.tryGet(descriptor)
    .setHealth(50);
core.get(descriptor)
    // @ts-expect-error The getter preserves concrete state methods.
    .SetUnknown(1);
core
    .get(descriptor)
    // @ts-expect-error A readonly view does not allow writing the top-level field.
    .read().health = 10;
host.sendEvent(descriptor.changedEvent, { state: registered, dirty: Dirty.Health });
// @ts-expect-error ChangedEvent preserves the section enum of the original state.
host.sendEvent(descriptor.changedEvent, { state: registered, dirty: 4 });
// @ts-expect-error ChangedEvent requires a concrete state instance.
host.sendEvent(descriptor.changedEvent, { state: { health: 10 }, dirty: 1 });
// @ts-expect-error Resource alias preserves the state type.
host.setResource(descriptor.resource, { name: 'Player' });
// @ts-expect-error stableId is required for every state descriptor.
state(() => {
    return new Player();
});
// @ts-expect-error State constructors must be callable without arguments.
state(PlayerWithSeed, { stableId: 'types.player.seeded' });

state(
    () => {
        return new Player();
    },
    {
        stableId: 'player',
        codec: {
            write: (data) => {
                return { health: data.health, name: data.name };
            },
            read: (value) => {
                if (
                    typeof value !== 'object' ||
                    value === null ||
                    !('health' in value) ||
                    !('name' in value) ||
                    typeof value.health !== 'number' ||
                    typeof value.name !== 'string'
                ) {
                    throw new Error('Invalid player');
                }

                return { health: value.health, name: value.name };
            },
        },
    },
);
