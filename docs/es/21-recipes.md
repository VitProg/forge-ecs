# Recetas

[Guía completa](index.md) · API **0.4.0**

Estas recetas muestran cómo combinar las API de ForgeECS en tareas completas de una aplicación. Úsalas como punto de partida para separar detección de cambios estructurales, conectar el bucle del host o integrar state con eventos. El host conserva el control sobre cuándo se ejecutan las etapas del mundo.

## Detectar → event → aplicar

Este ejemplo muestra el flujo completo: un detector stable envía comandos y el siguiente sistema cambia la estructura.

```ts
// doc-check: detect-apply
import { all, component, createWorld, event } from '@forge-ecs/core';
import type { EntityGID } from '@forge-ecs/core';

const Health = component(() => {
    return { value: 0 };
});
const destroyRequested = event<{ target: EntityGID }>();
const ecs = createWorld();

ecs.types.component(Health);
ecs.systems.addUpdate((_dt, world) => {
    world.query(all(Health))
        .forEachStable((entity) => {
            if (entity.read(Health).value <= 0) {
                world.sendEvent(destroyRequested, { target: entity.gid });
            }
        });
}, 100);
ecs.systems.addEventReceiver(
    destroyRequested,
    (command, world) => {
        const target = world.resolve(command.target);

        target?.destroy();
    },
    200,
);
ecs.initialize();
ecs.newEntity()
    .set(Health, { value: 0 });
ecs.update(1 / 60);

if (ecs.entityCount !== 0) {
    throw Error('Detección/aplicación');
}

ecs.dispose();
```

Si varios detectores pueden emitir el comando, `destroy` debe tolerar un duplicado según la lógica del dominio; `resolve` de un gid obsoleto devuelve `undefined`. No pases un ID numérico sin más, ya que el slot podría reutilizarse antes de aplicar el comando.

## Bucle host del navegador

```ts
let previous = performance.now();

function frame(now: number): void {
    const dt = Math.min((now - previous) / 1000, 0.1);

    previous = now;
    ecs.update(dt);
    ecs.late(dt);
    ecs.render(dt);
    requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
```

Limitar `dt` es una política del ejemplo, no una función de ECS. El host implementa por separado el accumulator de fixed-step, la pausa, la pérdida de foco y el renderizado. Al cerrar la aplicación, detén el loop y después libera el mundo con `dispose`.

## Conectar Pixi/física

Guarda el renderer/world de física como resource y los handles en componentes con `onDelete`. Detect/Apply actualiza los datos lógicos y el sistema render sincroniza la representación. Conecta features mediante events/state en vez de referencias ocultas a un mundo global. El paquete todavía no incluye adaptadores para Pixi/Box2D/Clipper.

---

[← Almacenamiento y memoria](20-storage-and-performance.md) · [Índice](index.md) · [Arquitectura y límites →](22-limits.md)
