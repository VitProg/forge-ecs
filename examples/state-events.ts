import { createWorld, event, FeatureBase, state, StateBase } from '../src/index.js';
import type { World } from '../src/index.js';

enum PlayerDirty {
    None = 0,
    Health = 1,
    All = 1,
}

/** Доменные setters сохраняют типы и инкапсулируют dirty-маску. */
class PlayerState extends StateBase<PlayerDirty, { health: number }> {
    constructor() {
        super({ health: 100 }, PlayerDirty.All);
    }

    setHealth(value: number): void {
        this.setFieldApprox('health', value, PlayerDirty.Health);
    }
}

const player = state(
    () => {
        return new PlayerState();
    },
    { stableId: 'example.player' },
);
const damage = event<{ amount: number }>();

/** Feature связывает state и события, не обращаясь к другой feature напрямую. */
class PlayerFeature extends FeatureBase {
    override registerTypes(world: World): void {
        world.types.event(damage);
    }

    override registerState(world: World): void {
        world.state.register(player);
    }

    override registerSystems(world: World): void {
        world.systems.addEventReceiver(damage, (damage, current) => {
            const state = current.state.get(player);

            state.setHealth(state.read().health - damage.amount);
        });
    }
}

const world = createWorld();

world.features.add(new PlayerFeature());
world.initialize();

const first = world.registerEventReceiver(player.changedEvent);
const second = world.registerEventReceiver(player.changedEvent);

world.sendEvent(damage, { amount: 15 });
world.sendEvent(damage, { amount: 10 });
world.update(1 / 60); // Встроенный barrier объединит два изменения в один ChangedEvent.

let changes = 0;

first.forEach((event) => {
    if (
        event.value.state.read().health !== 75 ||
        event.value.dirty !== PlayerDirty.Health
    ) {
        throw new Error('State/event integration failed');
    }

    changes++;
});
second.forEach((event) => {
    if (event.value.state !== world.getResource(player.resource)) {
        throw new Error('Resource alias copied state');
    }

    changes++;
});

if (changes !== 2 || world.state.hasChanges()) {
    throw new Error('Independent receivers or dirty barrier failed');
}

world.dispose();
console.log(
    'state-events: feature → два damage → один state batch → два независимых receiver; cleanup OK',
);
