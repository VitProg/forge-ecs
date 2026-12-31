# Типизированное состояние и уведомления об изменениях

[← К примерам](../examples.md)

## Назначение

Показывает descriptor состояния без классов, выведенные типы actions, именованные dirty sections, barrier `changedEvent` и resource alias.

## Как работает пример

1. Player data и action `damage` задаются через `state({ createData, actions })`.
2. Feature регистрирует descriptor и применяет события урона через полученный handle.
3. Два события урона обрабатываются так, что оба receivers получают одно объединённое изменение state.

## Ожидаемый результат

Health игрока равен 75, оба независимых receiver видят тот же handle, а у world нет ожидающих state changes.

## Запуск примера

`pnpm dlx @forge-ecs/examples state-events`

## Исходник

[examples/state-events.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/state-events.ts)

::: details Полный код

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
