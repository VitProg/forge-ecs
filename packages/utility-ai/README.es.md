# @forge-ecs/utility-ai

[Historial de cambios](CHANGELOG.es.md)

Selección tipada de acciones basada en Utility AI para ForgeECS. El paquete evalúa acciones de forma independiente en uno o varios canales, aplica decisiones y ejecuta los hooks `enter`, `update` y `exit` de cada acción activa.

Los canales permiten que un agente atienda varias preocupaciones. Puede patrullar o perseguir en movimiento y, de forma independiente, disparar o mantener el fuego en combate. Las acciones son descriptores tipados. Esto es un planificador de acciones, no un behavior tree, planificador GOAP ni editor visual de grafos.

## Instalación

```sh
pnpm add @forge-ecs/core @forge-ecs/utility-ai
```

## Ejemplo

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

Crea el controller antes de `ecs.initialize()`. Registra un componente interno y un sistema de actualización ordenado. Utility AI avanza con `ecs.update(dtSeconds)` una vez por fotograma. El controller no tiene un tick independiente.

## Decisiones y cadence

Cada canal selecciona por separado. La puntuación final es `rawScore * baseBias + additiveBias`, con valores predeterminados `1` y `0`. En un empate exacto gana la primera acción registrada. `thinkIntervalSeconds` define el intervalo entre evaluaciones y vale cero por defecto, lo que evalúa en cada actualización del mundo. `switchThreshold` conserva la acción actual hasta que otra puntuación la supere por más que el umbral. `minActiveSeconds` evita una salida temprana. `cooldownSeconds` se conserva por acción después de salir.

`ai.request(entity, channel?)` solicita una evaluación anticipada. Omitir el canal solicita todos. Las solicitudes desde callbacks se aplazan al tick siguiente, omiten cadence y no provocan una evaluación recursiva en el tick actual.

Cada actualización del mundo tiene tres fases: evaluar todos los canales elegibles, aplicar todas las transiciones y actualizar todas las acciones activas. La puntuación no depende del orden de actualización de las acciones.

## Estado y limpieza

`createState` crea estado mutable para la activación de una acción en un agente. TypeScript infiere su tipo en `enter`, `update` y `exit`. Un estado personalizado no vacío requiere una fábrica. El estado se aísla por agente y canal. `UtilityContext` contiene `entity`, `world`, `dtSeconds` y `nowSeconds` de la simulación.

`pause` y `resume` detienen o reanudan la evaluación y actualización de acciones en uno o todos los canales. `remove` ejecuta las salidas y elimina el registro del agente. `dispose` limpia los agentes vivos restantes y es idempotente. `getSnapshot` devuelve una vista congelada de solo lectura con decisiones, puntuaciones, pausa y tiempos.

El runtime descarta registros obsoletos en la siguiente actualización. Omite `exit` para una entidad ya destruida porque sus componentes dejaron de ser seguros para leer. Los snapshots de entidades obsoletas o no registradas son `undefined`. Las llamadas `add`, `remove`, `pause`, `resume` y `dispose` desde callbacks se rechazan. `request` está permitido y se aplaza. El paquete no serializa callbacks ni estado mutable de acciones.

## Ejemplo ejecutable enemy-drone

El ejemplo ejecutable [enemy-drone.ts](examples/enemy-drone.ts) usa los componentes `Position`, `Sensor` y `Energy`. El canal `Movement` elige entre `Patrol` y `ApproachThreat`, mientras `Combat` elige entre `HoldFire` y `FirePulse`. Las acciones de movimiento guardan un temporizador `elapsed` en el estado creado por `createState`.

Ejecútalo desde la raíz del repositorio:

```sh
corepack pnpm --filter @forge-ecs/utility-ai example
```

La primera actualización elige `Patrol` y `HoldFire`. Después el ejemplo hace visible el objetivo a distancia `3`, solicita una evaluación de ambos canales y comprueba la selección de `ApproachThreat` y `FirePulse`. Imprime las decisiones, elimina el agente y libera el mundo. Es un ejemplo de comportamiento headless, sin render ni interfaz.

## Desarrollo

```sh
pnpm --filter @forge-ecs/utility-ai build
pnpm --filter @forge-ecs/utility-ai typecheck
pnpm --filter @forge-ecs/utility-ai test
```

Consulta el [código fuente](https://github.com/VitProg/forge-ecs/tree/main/packages/utility-ai/src), la [guía en inglés](https://forge-ecs.vikbite.eu/utility-ai), la [guía en ruso](https://forge-ecs.vikbite.eu/ru/utility-ai) y esta [guía en español](https://forge-ecs.vikbite.eu/es/utility-ai).
