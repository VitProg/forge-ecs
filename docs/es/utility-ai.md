# Utility AI

[Historial de cambios](changelog/utility-ai.md)

`@forge-ecs/utility-ai` añade selección tipada de acciones basada en utilidad a un mundo ForgeECS. Evalúa acciones de forma independiente en uno o varios canales, aplica decisiones y ejecuta los hooks `enter`, `update` y `exit` de cada acción activa.

Un canal representa una preocupación. El movimiento puede elegir patrullar o perseguir y el combate puede elegir disparar o mantener el fuego. Cada canal tiene una acción activa. Es un planificador de acciones, no un behavior tree, planificador GOAP ni editor visual de grafos.

## Instalación

```sh
pnpm add @forge-ecs/core @forge-ecs/utility-ai
```

## Ejemplo funcional

```ts
import { component, createWorld } from '@forge-ecs/core';
import {
    createUtilityAI,
    defineUtilityAction,
    defineUtilityChannel,
    defineUtilityDomain,
} from '@forge-ecs/utility-ai';

const Sensor = component(() => {
    return { visible: false };
});
const Weapon = component(() => {
    return { ready: false };
});

const Patrol = defineUtilityAction({
    name: 'Patrol',
    createState() {
        return { elapsed: 0 };
    },
    score({ entity }) {
        return entity.read(Sensor).visible ? 0.1 : 1;
    },
    update({ dtSeconds }, state) {
        state.elapsed += dtSeconds;
    },
});
const Pursue = defineUtilityAction({
    name: 'Pursue',
    score({ entity }) {
        return entity.read(Sensor).visible ? 2 : 0;
    },
    minActiveSeconds: 0.25,
    cooldownSeconds: 0.5,
});
const Fire = defineUtilityAction({
    name: 'Fire',
    score({ entity }) {
        return entity.read(Weapon).ready ? 2 : 0;
    },
});
const HoldFire = defineUtilityAction({
    name: 'HoldFire',
    score({ entity }) {
        return entity.read(Weapon).ready ? 0 : 1;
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

const ecs = createWorld();

ecs.types
    .component(Sensor)
    .component(Weapon);
const ai = createUtilityAI(ecs, DroneAI);

ecs.initialize();

const drone = ecs
    .newEntity()
    .set(Sensor, { visible: true })
    .set(Weapon, { ready: true });
const scout = ecs
    .newEntity()
    .set(Sensor, { visible: false })
    .set(Weapon, { ready: false });

ai.add(drone);
ai.add(scout);
ecs.update(1 / 60);
ai.request(scout, Movement);
ecs.update(1 / 60);

console.log(ai.getSnapshot(drone)?.channels);
console.log(ai.getSnapshot(scout)?.channels);

ai.remove(drone);
ai.remove(scout);
ai.dispose();
ecs.dispose();
```

Los componentes `Sensor` y `Weapon` se registran antes de inicializar el mundo y cada agente recibe sus propios valores después de `ecs.initialize()`. Las puntuaciones leen los hechos de juego desde `context.entity`. `createState` mantiene el estado mutable de la acción por separado para cada agente. Usa resources o state del mundo para datos y servicios realmente compartidos, no para los sensores o armas de cada agente.

Llama a `createUtilityAI` antes de `ecs.initialize()`. Registra un componente interno y un sistema de actualización ordenado. `ecs.update(dtSeconds)` avanza el ECS y Utility AI una vez por fotograma. No hace falta un tick separado del controller.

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

## Ejemplo ejecutable enemy-drone

El ejemplo ejecutable [enemy-drone.ts](https://github.com/VitProg/forge-ecs/blob/main/packages/utility-ai/examples/enemy-drone.ts) usa los componentes `Position`, `Sensor` y `Energy`. El canal `Movement` elige entre `Patrol` y `ApproachThreat`, mientras `Combat` elige entre `HoldFire` y `FirePulse`. Las acciones de movimiento guardan un temporizador `elapsed` en el estado creado por `createState`.

Ejecútalo desde la raíz del repositorio:

```sh
corepack pnpm --filter @forge-ecs/utility-ai example
```

La primera actualización elige `Patrol` y `HoldFire`. Después el ejemplo hace visible el objetivo a distancia `3`, solicita una evaluación de ambos canales y comprueba la selección de `ApproachThreat` y `FirePulse`. Imprime las decisiones, elimina el agente y libera el mundo. Es un ejemplo de comportamiento headless, sin render ni interfaz.

## Comprobaciones de desarrollo

```sh
pnpm --filter @forge-ecs/utility-ai build
pnpm --filter @forge-ecs/utility-ai typecheck
pnpm --filter @forge-ecs/utility-ai test
```

[Código fuente del paquete](https://github.com/VitProg/forge-ecs/tree/main/packages/utility-ai/src) · [README del paquete](https://github.com/VitProg/forge-ecs/tree/main/packages/utility-ai)
