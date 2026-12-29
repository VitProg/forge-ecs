# Typed state and change notifications

[← Back to examples](../examples.md)

## Purpose

Combines `StateBase`, typed state access, dirty masks, `changedEvent`, and event receivers.

## How it works

1. Define `PlayerState` with typed data and a domain setter that marks its dirty flag.
2. Register state and systems through a feature and attach two receivers to `changedEvent`.
3. Send damage events, let the system update state, then compare notifications and the dirty barrier.

## Expected result

Assertions confirm that a domain setter changes the value, marks the intended state, and produces a notification that a receiver can read.

## Run this example

`pnpm build`

`node dist/examples/state-events.js`

## Source

[https://github.com/VitProg/forge-ecs/blob/main/examples/state-events.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/state-events.ts)

<details>
<summary>Full source</summary>

Complete source code follows.

```typescript
import { createWorld, event, FeatureBase, state, StateBase } from '../src/index.js';
import type { World } from '../src/index.js';

enum PlayerDirty {
    None = 0,
    Health = 1,
    All = 1,
}

/** Domain setters preserve types and encapsulate the dirty mask. */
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

/** The feature connects state and events without directly calling another feature. */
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
world.update(1 / 60); // The built-in barrier combines both mutations into one change event.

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
    'state-events: feature, batched damage, independent change receivers, cleanup',
);
```

</details>
