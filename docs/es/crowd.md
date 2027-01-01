# Separación de grupos

[Historial de cambios](changelog/crowd.md)

Ayuda a entidades cercanas a caminar juntas y mantener posiciones estables de espera. Utiliza el índice espacial compartido y Position numérico para peatones, colas y evasión local.

## Instalación

```sh
pnpm add @forge-ecs/core @forge-ecs/movement @forge-ecs/spatial @forge-ecs/crowd
```

## Ejemplo

```ts
import { createWorld } from '@forge-ecs/core';
import { Position } from '@forge-ecs/movement';
import { CrowdBody, createCrowdResolver, registerCrowdTypes } from '@forge-ecs/crowd';

const ecs = createWorld();

ecs.types.component(Position);
registerCrowdTypes(ecs);
ecs.initialize();
const actor = ecs.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(CrowdBody, { radius: 0.2, personalClearance: 0.08, priority: 1 });
const crowd = createCrowdResolver(ecs, {
    cellSize: 1,
    maxBodyRadius: 0.5,
    maxPersonalClearance: 0.3,
});

crowd.sync([actor]);
const result = crowd.resolve(actor, {
    desiredMovement: { x: 0.05, y: 0 },
    maxLateralAdjustment: 0.02,
});
const position = actor.ref(Position);

position.x += result.movement.x;
position.y += result.movement.y;
crowd.update(actor);
crowd.dispose();
ecs.dispose();
```

## Cómo funciona

CrowdBody contiene radio, separación personal y prioridad. resolve devuelve el movimiento permitido y la causa del bloqueo sin modificar Position. La aplicación aplica el resultado y llama a update antes de procesar al siguiente participante. orderByCrowdPriority ofrece un orden determinista.

## Responsabilidades y límites

Incluye límites del corredor, comprobación del segmento recorrido y asignación de plazas estables. No planifica rutas ni concede permiso para cruzar una carretera, y no garantiza resolver cualquier atasco. El índice y las plazas pertenecen a un mundo y la aplicación debe reconstruirlos tras cargar; dispose es explícito. Se necesita spatial 0.2.0 o posterior compatible.

[Código del ejemplo](https://github.com/VitProg/forge-ecs/blob/main/packages/crowd/examples/crowd-separation.ts).

[Código del ejemplo de recuperación](https://github.com/VitProg/forge-ecs/blob/main/packages/crowd/examples/crowd-stuck-recovery.ts). Ejecútalo con `pnpm --filter @forge-ecs/crowd example:stuck`. El umbral configurado por quien llama solo sirve para notificar que el progreso se ha detenido. La recuperación sigue siendo responsabilidad de la aplicación: este ejemplo retira el obstáculo y reintenta el movimiento. La biblioteca no teletransporta entidades ni elige una recuperación automática.

## Guardar y cargar

CrowdBody se guarda con el mundo. El índice espacial y las reservas de plazas son datos derivados de ejecución: la aplicación reconstruye el índice y restaura las plazas según su lógica de colas después de cargar.
