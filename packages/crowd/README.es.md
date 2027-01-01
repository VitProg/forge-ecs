# @forge-ecs/crowd

[Historial de cambios](CHANGELOG.es.md)

Separación local de movimiento para ForgeECS. Lee el `Position` numérico compartido de `@forge-ecs/movement` y usa el buffer broadphase reutilizable de `@forge-ecs/spatial`.

## Instalación

```sh
pnpm add @forge-ecs/core @forge-ecs/movement @forge-ecs/spatial @forge-ecs/crowd
```

## Inicio rápido

```ts
import { createWorld } from '@forge-ecs/core';
import { Position } from '@forge-ecs/movement';
import { CrowdBody, createCrowdResolver, registerCrowdTypes } from '@forge-ecs/crowd';

const world = createWorld();

world.types.component(Position);
registerCrowdTypes(world);
world.initialize();

const agent = world.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(CrowdBody, { radius: 0.2, personalClearance: 0.08, priority: 1 });
const crowd = createCrowdResolver(world, {
    cellSize: 1,
    maxBodyRadius: 0.5,
    maxPersonalClearance: 0.3,
});

crowd.sync([agent]);
const result = crowd.resolve(agent, {
    desiredMovement: { x: 0.1, y: 0 },
    maxLateralAdjustment: 0.1,
});
const position = agent.ref(Position);

position.x += result.movement.x;
position.y += result.movement.y;
crowd.update(agent);

crowd.dispose();
world.dispose();
```

## Movimiento y orden

`resolve` lee el `Position` y `CrowdBody` autoritativos y devuelve un delta permitido. No escribe `Position` ni ejecuta el seguimiento de rutas. Procesa las entidades en un orden determinista, aplica cada delta mediante el propietario de movimiento o de ruta y llama a `crowd.update(entity)` antes de resolver la siguiente entidad. Así, la nueva posición ECS se publica de inmediato en el índice espacial. `orderByCrowdPriority` ordena por prioridad descendente y después por ID local.

`CrowdBody.radius` y `personalClearance` son los tamaños autoritativos. Los límites `maxBodyRadius` y `maxPersonalClearance` acotan la búsqueda broadphase. Superar un límite produce un error. El corredor opcional define origen, tangente, semiancho y ajuste lateral máximo. Si una entidad empieza fuera del corredor seguro, el movimiento puede acercarla gradualmente al borde. No se teletransporta al interior.

Cuando el resolver elige un lado de paso, lo conserva para la generación exacta de la entidad. Los pequeños cambios de posición no cambian de lado sin necesidad, aunque puede cambiar si no hay una opción segura en el lado guardado. `corridor.preferredSide` fija explícitamente el lado de una solicitud y omite la preferencia guardada. `clear`, `sync`, `remove` y `dispose` limpian las elecciones derivadas correspondientes. Esta histéresis local reduce las oscilaciones de lado, pero no garantiza resolver todos los atascos.

`blockedReason` puede ser `none`, `neighbor`, `corridor` o `zero-movement`. Describe por qué se aceptó o detuvo la solicitud local. El paquete no garantiza desbloquear toda geometría.

`createCrowdProgressObserver(world, { stuckAfterSeconds })` puede observar el desplazamiento ECS real después de que el propietario del movimiento aplique un paso. Emite una sola `CrowdStuckObservation` por un intervalo continuo sin progreso, con el GID exacto de la entidad. `minimumProgressDistance` define cuánto desplazamiento real reinicia el intervalo. La observación solo es una señal. El código llamador decide si espera, revisa una ruta o prueba otra solicitud segura. El observer nunca omite el resolver, el corredor ni las comprobaciones de colisión swept. Llama a `remove` cuando una entidad sale, `reset` después de rebasar un mundo vivo, `clear` al reemplazar el conjunto observado y `dispose` al terminar el observer.

## Ciclo de vida y espacios

`sync(entities)` reconstruye el índice, `update(entity)` se llama después de aplicar una posición nueva y `remove(entity)` cuando la entidad deja de participar. `sync` limpia antes de iterar y puede dejar el índice parcial si la iteración o validación falla. En los ticks normales actualiza solo miembros que se muevan. `clear` limpia posiciones y `dispose` cierra el resolver.

`createStableSlotAllocator(world)` reserva slots enteros estables para identidades exactas y vivas de un mundo. Los propietarios obsoletos se limpian al adquirir o consultar, o con `pruneStale`. `stableSlotPosition` convierte un slot en un punto sobre una tangente. Los slots son datos derivados. La posición ECS sigue siendo autoritativa.

El índice espacial y las reservas de slots solo existen durante la ejecución y no se restauran con snapshots ECS. Después de un reset o una carga, crea de nuevo el resolver y reconstruye el índice. Si la aplicación necesita persistir asignaciones de espera, debe guardar su propio componente de asignación y restaurar las reservas a partir de él.

`CrowdBody` tiene un stable ID versionado, por lo que radio, clearance y prioridad sobreviven a `World.save()` y `World.load()`. Los buffers espaciales y las reservas de slots siguen siendo datos derivados de ejecución y se reconstruyen por separado.

Ejemplos ejecutables: [crowd-separation.ts](examples/crowd-separation.ts) y [crowd-stuck-recovery.ts](examples/crowd-stuck-recovery.ts). El segundo se ejecuta con `pnpm --filter @forge-ecs/crowd example:stuck` y muestra un bloqueo prolongado, la señal del observer y la reanudación del movimiento después de que el llamador retire un obstáculo.

## Desarrollo

```sh
pnpm --filter @forge-ecs/crowd typecheck
pnpm --filter @forge-ecs/crowd test
pnpm --filter @forge-ecs/crowd example
```
