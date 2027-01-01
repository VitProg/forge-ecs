# Movimiento

[Historial de cambios](changelog/movement.md)

Componentes y sistemas compartidos para mover objetos en un plano bidimensional. Sirve para partículas, personajes y otras entidades que se desplazan por velocidad, sin depender del motor gráfico.

## Instalación

```sh
pnpm add @forge-ecs/core @forge-ecs/movement
```

## Ejemplo

```ts
import { createWorld } from '@forge-ecs/core';
import {
    createMovementFeature,
    FreeMovementTag,
    Position,
    PreviousPosition,
    Rotation,
    Velocity,
} from '@forge-ecs/movement';

const ecs = createWorld();

ecs.addFeature(createMovementFeature());
ecs.initialize();
const actor = ecs.newEntity()
    .set(Position, { x: 0, y: 0 })
    .set(PreviousPosition, { x: 0, y: 0 })
    .set(Rotation, { angle: 0 })
    .set(Velocity, { x: 3, y: 0 })
    .setTag(FreeMovementTag);

ecs.update(0.5);
console.log(actor.read(Position).x);
ecs.dispose();
```

## Cómo funciona

Position y Velocity contienen x/y; Rotation guarda radianes. Los datos numéricos usan columnas F32. FreeMovementTag activa el movimiento libre: las entidades sin esa etiqueta no se desplazan. En el ejemplo, x pasa a 1.5 después de medio segundo.

## Responsabilidades y límites

Primero se conserva la pose anterior, después se aplica la velocidad y se actualiza la orientación. También se pueden usar createPoseHistorySystem, createFreeMovementSystem y createVelocityOrientationSystem por separado. La aplicación decide la frecuencia de ecs.update. Las rutas, los obstáculos y la interpolación visual pertenecen a otros sistemas.

[Código del ejemplo](https://github.com/VitProg/forge-ecs/blob/main/packages/movement/examples/free-movement.ts).

## Guardar y cargar

Los componentes compartidos de pose y velocidad y FreeMovementTag tienen identificadores estables y se incluyen en ecs.save(). Obtenga de nuevo las entidades después de ecs.load(): las referencias anteriores a la carga ya no son válidas.
