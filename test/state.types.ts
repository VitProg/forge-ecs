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
        // @ts-expect-error имя обязано быть ключом data
        this.setField('heath', 10, Dirty.Health);
        // @ts-expect-error тип значения определяется выбранным полем
        this.setField('health', '10', Dirty.Health);
        // @ts-expect-error approx доступен только числовым полям
        this.setFieldApprox('name', 'test', Dirty.Name);
        // @ts-expect-error dirty section сохраняет тип enum
        this.setField('health', 10, 4);
    }
}

declare const host: StateHost;
const core = new CoreState(host);
const descriptor = state(() => {
    return new Player();
});
const registered: Player = core.register(descriptor);
const fromGet: Player = core.get(descriptor);
const fromTry: Player | undefined = core.tryGet(descriptor);

registered.setHealth(20);
fromGet.setName('Pilot');
fromTry?.setHealth(10);
// @ts-expect-error отсутствие state нельзя игнорировать
core.tryGet(descriptor)
    .setHealth(50);
core.get(descriptor)
    // @ts-expect-error getter сохраняет конкретные методы state
    .SetUnknown(1);
core
    .get(descriptor)
    // @ts-expect-error readonly view не разрешает запись верхнего поля
    .read().health = 10;
host.sendEvent(descriptor.changedEvent, { state: registered, dirty: Dirty.Health });
// @ts-expect-error ChangedEvent сохраняет enum секций исходного state
host.sendEvent(descriptor.changedEvent, { state: registered, dirty: 4 });
// @ts-expect-error ChangedEvent требует конкретный state instance
host.sendEvent(descriptor.changedEvent, { state: { health: 10 }, dirty: 1 });
// @ts-expect-error resource alias сохраняет тип state
host.setResource(descriptor.resource, { name: 'Player' });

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
