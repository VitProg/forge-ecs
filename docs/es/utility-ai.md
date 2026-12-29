# Utility AI

`@forge-ecs/utility-ai` añade selección tipada de acciones basada en utilidad a un mundo ForgeECS. Evalúa acciones de forma independiente en uno o varios canales, aplica decisiones y ejecuta los hooks `enter`, `update` y `exit` de cada acción activa.

Un canal representa una preocupación. El movimiento puede elegir patrullar o perseguir y el combate puede elegir disparar o mantener el fuego. Cada canal tiene una acción activa. Es un planificador de acciones, no un behavior tree, planificador GOAP ni editor visual de grafos.

## Instalación

```sh
pnpm add @forge-ecs/core @forge-ecs/utility-ai
```

## Ejemplo funcional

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
    update: (context, state) => {
        state.elapsed += context.dtSeconds;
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
    name: 'Fire',
    score: () => {
        return weaponReady ? 2 : 0;
    },
});
const HoldFire = defineUtilityAction({
    name: 'Hold fire',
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
const Drone = defineUtilityDomain({
    name: 'Drone',
    channels: [Movement, Combat],
});

const ai = createUtilityAI(world, Drone);
const drone = world.newEntity();

ai.add(drone);
world.initialize();

world.update(1 / 60);
ai.request(drone, Movement);
world.update(1 / 60);
const snapshot = ai.getSnapshot(drone);

console.log(snapshot?.channels);

ai.remove(drone);
ai.dispose();
world.dispose();
```

Llama a `createUtilityAI` antes de `world.initialize()`. Registra un componente interno y un sistema de actualización ordenado. `world.update(dtSeconds)` avanza el ECS y Utility AI una vez por fotograma. No hace falta un tick separado del controller.

## Puntuación y selección

`score(context)` devuelve la puntuación inicial. El runtime calcula `rawScore * baseBias + additiveBias`. Los valores predeterminados son `1` y `0`. En un empate exacto gana la primera acción registrada.

Los canales evalúan de forma independiente. `thinkIntervalSeconds` define el intervalo entre evaluaciones y vale cero por defecto, lo que evalúa en cada actualización del mundo. `switchThreshold` conserva la acción actual mientras una alternativa no la supere por más que el umbral. `minActiveSeconds` fija la duración mínima de una acción. `cooldownSeconds` se lleva por separado para cada acción tras su salida.

`ai.request(entity, channel?)` solicita una evaluación anticipada. Si se omite el canal, se solicitan todos. Las solicitudes desde callbacks se aplazan al tick siguiente y omiten cadence sin provocar reevaluación recursiva en el tick actual.

Cada actualización del mundo tiene tres fases: evaluar todos los canales elegibles, aplicar transiciones y actualizar acciones activas. Así todas las puntuaciones se calculan antes de cualquier action update de ese tick.

## Estado y ciclo de vida

`createState` crea estado mutable por agente cuando se activa una acción. TypeScript infiere su tipo en `enter`, `update` y `exit`. Un estado personalizado no vacío requiere una fábrica. El estado se aísla por agente y canal. `UtilityContext` contiene `entity`, `world`, `dtSeconds` y `nowSeconds` de la simulación.

`pause(entity, channel?)` y `resume(entity, channel?)` detienen o reanudan la evaluación y actualización. `remove(entity)` ejecuta las salidas y elimina el agente. `dispose()` finaliza acciones de los agentes vivos restantes y es idempotente. `getSnapshot(entity)` devuelve una vista congelada de solo lectura con decisiones, puntuaciones, pausa y tiempos.

Si una entidad se destruye externamente, el runtime descarta su registro obsoleto en la siguiente actualización. Omite `exit` para una entidad ya destruida porque sus componentes dejaron de ser seguros para leer. El snapshot de una entidad obsoleta o no registrada es `undefined`.

Las llamadas `add`, `remove`, `pause`, `resume` y `dispose` desde callbacks se rechazan para evitar cambios estructurales reentrantes. `request` está permitido y se aplaza. El paquete no serializa callbacks ni estado mutable de acciones.

## Comprobaciones de desarrollo

```sh
pnpm --filter @forge-ecs/utility-ai build
pnpm --filter @forge-ecs/utility-ai typecheck
pnpm --filter @forge-ecs/utility-ai test
```

[Código fuente del paquete](https://github.com/VitProg/forge-ecs/tree/main/packages/utility-ai/src) · [README del paquete](https://github.com/VitProg/forge-ecs/tree/main/packages/utility-ai)
