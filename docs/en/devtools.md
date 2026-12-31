# Chrome DevTools

ForgeECS DevTools is a read-only Chrome panel for explicitly registered worlds. The optional adapter exposes a development bridge and bounded diagnostic capture.

## Installation

Install the adapter alongside your application’s core. Core 0.5.0 supports public-query fallback and application marks. Native bounded scans and dispatch observers require core 0.5.2.

```sh
npm install --save-dev @forge-ecs/devtools@0.1.0
```

```sh
npm install @forge-ecs/core@0.5.2
```

## Vite integration

The following module owns its world. Call dispose on application shutdown. Vite HMR also disposes it and cancels a pending adapter import. In an existing application, keep world ownership in your host lifecycle.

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
let measuredMove: SystemFunction | undefined;

world.systems.addUpdate((dt, ecs) => {
    return (measuredMove ?? move)(dt, ecs);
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

            const devtools = attachDevtools({
                enabled: true,
                worlds: [
                    {
                        world,
                        label: 'Game',
                        observeCore: true,
                        descriptors: [{ id: 'position', definition: Position }],
                        resources: [
                            { id: 'settings', definition: Settings },
                            {
                                id: 'simulation',
                                definition: Simulation.resource,
                                stateId: 'simulation',
                            },
                        ],
                        states: [{ id: 'simulation', definition: Simulation }],
                        events: [{ id: 'pulse', definition: Pulse }],
                        systems: [{ id: 'move', label: 'Movement', phase: 'update' }],
                    },
                ],
            });

            connection = devtools;
            measuredMove = devtools.instrumentSystem(
                devtools.worldId(world)!,
                'move',
                move,
            );
        })
        .catch(console.error);
}

export function dispose() {
    if (stopped) {
        return;
    }

    stopped = true;
    measuredMove = undefined;
    connection?.dispose();
    world.dispose();
}
import.meta.hot?.dispose(dispose);
// The host loop calls world.update(dt) and world.late(dt).
```

## Registration and capture

Register stable IDs for descriptors, states, resources, events and systems. IDs are local to each catalog. A state resource alias uses stateId and the matching state resource token. Use project callbacks for trusted custom projections, present for resources that may contain undefined, and revision(entity) for mutable Multi indices. addWorld returns a disposable registration.

Enable Events History, State Change Log or Systems profiling explicitly. Leases last 30 seconds; reading does not renew them. Native observation reports send/dispatch outcomes, including sends without receivers. It does not record every field assignment. On older core builds, recordEvent and captureState provide explicit application marks and observations. System timings cover synchronous wrapped calls; instrumentDefinition returns a core system factory. Wrap the inner callback of a rate-limited system to measure actual invocations.

## Chrome workflow

Download the extension ZIP from the project’s GitHub Releases when available. Unzip it, open chrome://extensions, enable Developer mode and choose Load unpacked on the folder containing manifest.json. Open DevTools on the application page and select ForgeECS. Select a world, inspect entities and relations, run queries, and open Resources, State, Events and Systems. Start recording explicitly. Pause affects the view, Stop ends capture and Clear view clears the local display. Known direct iframe URLs can be added in Settings; duplicate URLs, nested frames and workers are unsupported. No Chrome Web Store release is implied.

[GitHub Releases](https://github.com/VitProg/forge-ecs-devtools/releases)

## Production builds

Use compile-time guards around dynamic imports. For esbuild define `DEVTOOLS_ENABLED` as true in development and false in production; for webpack use DefinePlugin with the same literal and production mode. Guard both imports and registration. Check every emitted chunk, source map and module graph for the adapter and bridge, and test that the production page has no bridge. Test a development build and HMR teardown separately. SSR must avoid browser globals until the client starts.

For a separate entry module, declare the build flag and reuse the attach/dispose lifecycle above.

```ts
declare const DEVTOOLS_ENABLED: boolean;

if (DEVTOOLS_ENABLED && typeof window !== 'undefined') {
    // Load and attach the adapter using the lifecycle shown above.
}
```

```sh
npx esbuild src/main.ts --bundle --splitting --format=esm --define:DEVTOOLS_ENABLED=true --outdir=dist-dev
npx esbuild src/main.ts --bundle --splitting --format=esm --define:DEVTOOLS_ENABLED=false --outdir=dist-prod
```

```js
// webpack.config.mjs
import webpack from 'webpack';

export default (_env, argv) => {
    return {
        mode: argv.mode ?? 'production',
        entry: './src/main.ts',
        plugins: [
            new webpack.DefinePlugin({
                DEVTOOLS_ENABLED: JSON.stringify(argv.mode === 'development'),
            }),
        ],
    };
};
```

## Limits and safety

Entity and relation handles include session/world, epoch and generation. Structural changes invalidate cursors. Native scans bound visited slots or neighbors; legacy queries and adjacency reads may materialize entire collections and show a cost warning. Multi indices are not stable without an application revision. Journals are bounded to 1,000 records and 1 MiB per stream; gaps and dropped records are reported. Snapshotting avoids getters and toJSON, but application projectors and proxy traps can execute code. Do not expose the bridge in production.

## Reference

The bridge uses protocol version 1. Import @forge-ecs/devtools/protocol for wire types and constants without loading the adapter. Importing the adapter alone does not attach it. See [API reference](23-api-reference.md) and [installation](02-installation.md).
