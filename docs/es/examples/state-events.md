# Estado tipado y notificaciones de cambios

[← Volver a ejemplos](../examples.md)

## Objetivo

Combina `StateBase`, acceso a estado tipado, máscaras dirty, `changedEvent` y receptores de eventos.

## Cómo funciona

1. Define `PlayerState` con datos tipados y un setter de dominio que marca su dirty flag.
2. Registra estado y sistemas mediante una feature y conecta dos receptores a `changedEvent`.
3. Envía eventos de daño, deja que el sistema cambie el estado y compara notificaciones y la barrera dirty.

## Resultado esperado

Las comprobaciones confirman que un setter de dominio cambia el valor, marca el estado previsto y produce una notificación que puede leer un receptor.

## Ejecutar este ejemplo

`pnpm build`

`node dist/examples/state-events.js`

## Código fuente

[https://github.com/VitProg/forge-ecs/blob/main/examples/state-events.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/state-events.ts)

<details>
<summary>Código completo</summary>

A continuación aparece el código completo.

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
