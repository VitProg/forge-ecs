# Un sistema de actualización pequeño

[← Volver a ejemplos](../examples.md)

## Objetivo

Crea componentes de posición y velocidad, excluye entidades con el tag `Dead` mediante `none` y actualiza las entidades coincidentes en un sistema `addUpdate`.

## Cómo funciona

1. Registra posición, velocidad y el tag `Dead`.
2. Añade un sistema update que consulta ambos componentes y excluye entidades con `Dead`.
3. Deja que el host invoque el update y compara las posiciones de la entidad móvil y la excluida.

## Resultado esperado

Ejecuta la actualización del host y comprueba la posición resultante, mientras que una entidad excluida permanece intacta.

## Ejecutar este ejemplo

`pnpm build`

`node dist/examples/movement.js`

## Código fuente

[https://github.com/VitProg/forge-ecs/blob/main/examples/movement.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/movement.ts)

<details>
<summary>Código completo</summary>

A continuación aparece el código completo.

```typescript
import { all, component, createWorld, none, tag } from '../src/index.js';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Velocity = component(() => {
    return { x: 0, y: 0 };
});
const Dead = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity)
    .tag(Dead);
ecs.systems.addUpdate((dt) => {
    ecs.query(all(Position, Velocity), none(Dead))
        .forEach((entity) => {
            const p = entity.ref(Position);
            const v = entity.read(Velocity);

            p.x += v.x * dt;
            p.y += v.y * dt;
        });
});
ecs.initialize();

const entity = ecs.newEntity()
    .set(Position, { x: 10, y: 20 })
    .set(Velocity, { x: 2, y: 0 });

ecs.update(0.5);

if (entity.read(Position).x !== 11) {
    throw new Error('Movement failed');
}

console.log('movement: system update and component mutation');
ecs.dispose();
```

</details>
