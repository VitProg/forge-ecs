# Estado tipado y notificaciones de cambio

[← Volver a los ejemplos](../examples.md)

## Propósito

Muestra el descriptor de estado sin clases, las acciones inferidas, las secciones dirty, la barrera `changedEvent` y el alias resource.

## Funcionamiento

1. Define los datos del jugador y la acción `damage` con `state({ createData, actions })`.
2. Registra el descriptor desde una feature y procesa eventos de daño mediante el handle devuelto.
3. Envía dos eventos de daño y comprueba que ambos receivers ven un único cambio agrupado.

## Resultado esperado

La salud del jugador queda en 75, ambos receivers independientes observan el mismo handle y no quedan cambios pendientes en el world.

## Ejecutar el ejemplo

`pnpm dlx @forge-ecs/examples state-events`

## Fuente

[examples/state-events.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/state-events.ts)

::: details Código completo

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
