# Chrome DevTools

ForgeECS DevTools es un panel de Chrome de solo lectura para mundos registrados explícitamente. El adaptador opcional crea un puente de desarrollo y capturas de diagnóstico limitadas.

## Instalación

Instala el adaptador junto al core de la aplicación. Core 0.5.0 admite consultas públicas y marcas de la aplicación. Los escaneos nativos limitados y los observadores de dispatch requieren core 0.5.1.

```sh
npm install --save-dev @forge-ecs/devtools@0.1.0
```

```sh
npm install @forge-ecs/core@0.5.1
```

## Integración con Vite

Este módulo es propietario del mundo. Llama a dispose al cerrar la aplicación. Vite HMR también libera recursos y evita conectar un import pendiente. En una aplicación existente, conserva la propiedad del mundo en su ciclo de vida.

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

## Registro y captura

Asigna IDs estables a descriptores, estados, recursos, eventos y sistemas. Cada catálogo tiene sus propios IDs. Para un recurso de estado indica stateId y el token resource correspondiente. project permite proyecciones de confianza, present distingue recursos con undefined y revision(entity) sigue cambios de índices Multi. addWorld devuelve un registro con dispose.

Activa Events History, State Change Log o Systems profiling explícitamente. Las concesiones duran 30 segundos y leer no las renueva. La observación nativa muestra resultados de send y dispatch, incluso sin receptores. No registra cada asignación. Con core antiguo, recordEvent y captureState aportan marcas y observaciones de la aplicación. Los tiempos cubren llamadas síncronas envueltas. instrumentDefinition devuelve una fábrica de sistemas core. Envuelve el callback interno de un sistema limitado por frecuencia.

## Uso en Chrome

Cuando esté disponible, descarga el ZIP de la extensión desde GitHub Releases del proyecto. Descomprímelo, abre chrome://extensions, activa Developer mode y elige Load unpacked para la carpeta con manifest.json. Abre DevTools en la página y selecciona ForgeECS. Elige un mundo, inspecciona entidades y relaciones, ejecuta consultas y abre Resources, State, Events y Systems. Inicia la captura explícitamente. Pause detiene la vista, Stop termina la captura y Clear view borra la lista local. Settings admite URLs de iframe directo conocido. URLs duplicadas, frames anidados y workers no son compatibles. No se presupone publicación en Chrome Web Store.

[GitHub Releases](https://github.com/VitProg/forge-ecs-devtools/releases)

## Compilación de producción

Protege los imports dinámicos con condiciones de compilación. En esbuild define `DEVTOOLS_ENABLED` como true en desarrollo y false en producción. En webpack usa DefinePlugin con el mismo literal y el modo production. Protege import y registro. Revisa todos los chunks, mapas y el grafo de módulos, y comprueba que la página de producción no tenga puente. Prueba desarrollo y limpieza HMR por separado. En SSR accede a globals del navegador solo al iniciar el cliente.

En un módulo de entrada independiente, declara la bandera de compilación y reutiliza el ciclo de conexión y cierre anterior.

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

## Límites y seguridad

Los handles incluyen sesión, mundo, época y generación. Los cambios estructurales invalidan cursores. Los escaneos nativos limitan slots o vecinos visitados. Las consultas y adyacencias antiguas pueden materializar colecciones completas y muestran su coste. Los índices Multi no son estables sin revisión. Cada flujo limita el diario a 1000 registros y 1 MiB, e informa de pérdidas. La captura evita getters y toJSON, pero los proyectores y traps de proxy pueden ejecutar código. No conectes el puente en producción.

## Referencia

El puente usa el protocolo 1. Importa @forge-ecs/devtools/protocol para tipos y constantes sin cargar el adaptador. Importar el adaptador no lo conecta. Consulta la [referencia API](23-api-reference.md) y la [instalación](02-installation.md).
