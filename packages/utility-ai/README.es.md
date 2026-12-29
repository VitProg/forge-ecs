# @forge-ecs/utility-ai

Selección tipada de acciones basada en Utility AI para ForgeECS. El paquete evalúa acciones de forma independiente en uno o varios canales, aplica decisiones y ejecuta los hooks `enter`, `update` y `exit` de cada acción activa.

Los canales permiten que un agente atienda varias preocupaciones. Puede patrullar o perseguir en movimiento y, de forma independiente, disparar o mantener el fuego en combate. Las acciones son descriptores tipados. Esto es un planificador de acciones, no un behavior tree, planificador GOAP ni editor visual de grafos.

## Instalación

```sh
pnpm add @forge-ecs/core @forge-ecs/utility-ai
```

## Ejemplo

```ts
import { createWorld } from '@forge-ecs/core';
import {
    createUtilityAI,
    defineUtilityAction,
    defineUtilityChannel,
    defineUtilityDomain,
} from '@forge-ecs/utility-ai';

const world = createWorld();
let targetVisible = false;
let weaponReady = true;

const Patrol = defineUtilityAction({
    name: 'Patrol',
    createState: () => {
        return { elapsed: 0 };
    },
    score: () => {
        return targetVisible ? 0.1 : 1;
    },
    enter: () => {
        console.log('Iniciar patrulla');
    },
    update: (context, state) => {
        state.elapsed += context.dtSeconds;
    },
    exit: () => {
        console.log('Finalizar patrulla');
    },
});

const Pursue = defineUtilityAction({
    name: 'Pursue',
    score: () => {
        return targetVisible ? 2 : 0;
    },
    minActiveSeconds: 0.25,
    cooldownSeconds: 0.5,
});

const Fire = defineUtilityAction({
    score: () => {
        return weaponReady ? 2 : 0;
    },
});
const HoldFire = defineUtilityAction({
    score: () => {
        return weaponReady ? 0 : 1;
    },
});
const Movement = defineUtilityChannel({
    name: 'Movement',
    actions: [Patrol, Pursue],
    thinkIntervalSeconds: 0.1,
    switchThreshold: 0.15,
});
const Combat = defineUtilityChannel({
    name: 'Combat',
    actions: [Fire, HoldFire],
    thinkIntervalSeconds: 0.05,
});
const DroneAI = defineUtilityDomain({
    name: 'Drone',
    channels: [Movement, Combat],
});

const ai = createUtilityAI(world, DroneAI);
const drone = world.newEntity();

ai.add(drone);
world.initialize();

world.update(1 / 60);
ai.request(drone, Movement);
world.update(1 / 60);
console.log(ai.getSnapshot(drone)?.channels);

ai.remove(drone);
ai.dispose();
world.dispose();
```

Crea el controller antes de `world.initialize()`. Registra un componente interno y un sistema de actualización ordenado. Utility AI avanza con `world.update(dtSeconds)` una vez por fotograma. El controller no tiene un tick independiente.

## Decisiones y cadence

Cada canal selecciona por separado. La puntuación final es `rawScore * baseBias + additiveBias`, con valores predeterminados `1` y `0`. En un empate exacto gana la primera acción registrada. `thinkIntervalSeconds` define el intervalo entre evaluaciones y vale cero por defecto, lo que evalúa en cada actualización del mundo. `switchThreshold` conserva la acción actual hasta que otra puntuación la supere por más que el umbral. `minActiveSeconds` evita una salida temprana. `cooldownSeconds` se conserva por acción después de salir.

`ai.request(entity, channel?)` solicita una evaluación anticipada. Omitir el canal solicita todos. Las solicitudes desde callbacks se aplazan al tick siguiente, omiten cadence y no provocan una evaluación recursiva en el tick actual.

Cada actualización del mundo tiene tres fases: evaluar todos los canales elegibles, aplicar todas las transiciones y actualizar todas las acciones activas. La puntuación no depende del orden de actualización de las acciones.

## Estado y limpieza

`createState` crea estado mutable para la activación de una acción en un agente. TypeScript infiere su tipo en `enter`, `update` y `exit`. Un estado personalizado no vacío requiere una fábrica. El estado se aísla por agente y canal. `UtilityContext` contiene `entity`, `world`, `dtSeconds` y `nowSeconds` de la simulación.

`pause` y `resume` detienen o reanudan la evaluación y actualización de acciones en uno o todos los canales. `remove` ejecuta las salidas y elimina el registro del agente. `dispose` limpia los agentes vivos restantes y es idempotente. `getSnapshot` devuelve una vista congelada de solo lectura con decisiones, puntuaciones, pausa y tiempos.

El runtime descarta registros obsoletos en la siguiente actualización. Omite `exit` para una entidad ya destruida porque sus componentes dejaron de ser seguros para leer. Los snapshots de entidades obsoletas o no registradas son `undefined`. Las llamadas `add`, `remove`, `pause`, `resume` y `dispose` desde callbacks se rechazan. `request` está permitido y se aplaza. El paquete no serializa callbacks ni estado mutable de acciones.

## Desarrollo

```sh
pnpm --filter @forge-ecs/utility-ai build
pnpm --filter @forge-ecs/utility-ai typecheck
pnpm --filter @forge-ecs/utility-ai test
```

Consulta el [código fuente](https://github.com/VitProg/forge-ecs/tree/main/packages/utility-ai/src), la [guía en inglés](https://forge-ecs.vikbite.eu/utility-ai), la [guía en ruso](https://forge-ecs.vikbite.eu/ru/utility-ai) y esta [guía en español](https://forge-ecs.vikbite.eu/es/utility-ai).
