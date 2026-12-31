# Typed state and change notifications

[← Back to examples](../examples.md)

## Purpose

Shows the class-free state descriptor, inferred actions, named dirty sections, the `changedEvent` barrier, and the resource alias.

## How it works

1. Define player data and the `damage` action with `state({ createData, actions })`.
2. Register the descriptor from a feature and route damage events through the returned handle.
3. Send two damage events and verify that both receivers see one coalesced state change.

## Expected result

The player health becomes 75, both independent receivers observe the same handle, and the world has no pending state changes.

## Run this example

`pnpm dlx @forge-ecs/examples state-events`

## Source

[examples/state-events.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/state-events.ts)

::: details Full source

```typescript
import { createFeature, createWorld, event, state } from '@forge-ecs/core';

const Player = state({
    stableId: 'example.player',
    sections: {
        Health: 1,
    } as const,
    createData() {
        return {
            health: 100,
        };
    },
    actions(context) {
        return {
            damage(amount: number) {
                context.set('health', Math.max(0, context.read().health - amount), [
                    'Health',
                ]);
            },
        };
    },
});

const damage = event<{ amount: number }>();

/** The feature connects state and events without directly calling another feature. */
const PlayerFeature = createFeature({
    registerTypes(world) {
        world.types.event(damage);
    },
    registerState(world) {
        world.state.register(Player);
    },
    registerSystems(world) {
        world.systems.addEventReceiver(damage, (payload, current) => {
            current.state.get(Player).actions.damage(payload.amount);
        });
    },
});

const world = createWorld()
    .addFeature(PlayerFeature);

world.initialize();

const first = world.registerEventReceiver(Player.changedEvent);
const second = world.registerEventReceiver(Player.changedEvent);
const player = world.state.get(Player);

world.sendEvent(damage, { amount: 15 });
world.sendEvent(damage, { amount: 10 });
world.update(1 / 60); // The built-in barrier combines both mutations into one change event.

let changes = 0;

first.forEach((entry) => {
    if (
        entry.value.state !== player ||
        entry.value.state.read().health !== 75 ||
        entry.value.dirty !== 1
    ) {
        throw new Error('State/event integration failed');
    }

    changes++;
});
second.forEach((entry) => {
    if (entry.value.state !== world.getResource(Player.resource)) {
        throw new Error('Resource alias copied state');
    }

    changes++;
});

if (changes !== 2 || world.state.hasChanges()) {
    throw new Error('Independent receivers or dirty barrier failed');
}

world.dispose();
console.log(
    'state-events: object actions, feature event barrier, independent receivers, cleanup',
);
```

:::
