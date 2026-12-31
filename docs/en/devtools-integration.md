# Extended DevTools integration

This optional reference includes a complete example with states, resources, events and system profiling. For basic setup, return to the [DevTools guide](devtools.md).

```ts
import {
    all,
    component,
    createWorld,
    event,
    resource,
    state,
    type SystemFunction,
} from '@forge-ecs/core';

const world = createWorld();
const Position = component(
    () => {
        return { x: 0 };
    },
    { name: 'Position' },
);
const Settings = resource<{ speed: number }>({ name: 'Settings' });
const Pulse = event<number>({ name: 'Pulse' });
const Simulation = state({
    stableId: 'demo.simulation',
    createData: () => {
        return { ticks: 0 };
    },
});

world.types.component(Position);
world.setResource(Settings, { speed: 2 });
const simulation = world.state.register(Simulation);

world.newEntity()
    .set(Position, { x: 0 });

const move: SystemFunction = (dt, ecs) => {
    const speed = ecs.getResource(Settings).speed;

    ecs.query(all(Position))
        .forEachStableEntityComponents((_entity, p) => {
            p.x += speed * dt;
        });
};

world.systems.addUpdate(move, 0, {
    name: 'Movement',
    description: 'Moves positions using the configured speed',
});
world.systems.addRateLimitedUpdate(1, () => {
    const ticks = simulation.read().ticks + 1;

    simulation.set('ticks', ticks);
    world.sendEvent(Pulse, ticks);
});
world.initialize();

let stopped = false;
let connection: { dispose(): void } | undefined;

if (import.meta.env.DEV && typeof window !== 'undefined') {
    void import('@forge-ecs/devtools')
        .then(({ attachDevtools }) => {
            if (stopped) {
                return;
            }

            const devtools = attachDevtools(world, { label: 'Game' });

            connection = devtools;
        })
        .catch(console.error);
}

export function dispose() {
    if (stopped) {
        return;
    }

    stopped = true;
    connection?.dispose();
    world.dispose();
}
import.meta.hot?.dispose(dispose);
// The host loop calls world.update(dt) and world.late(dt).
```
