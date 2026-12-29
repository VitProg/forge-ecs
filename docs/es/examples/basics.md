# Mundos, entidades e identidad

[← Volver a ejemplos](../examples.md)

## Objetivo

Presenta `createWorld`, `component`, la creación de entidades, `EntityGID`, `resolve`, la destrucción y la reutilización de slots.

## Cómo funciona

1. Crea un mundo, registra `Position` e inicializa el registro de tipos.
2. Crea una entidad, guarda su GID y comprueba que `resolve` devuelve el handle activo.
3. Destrúyela, crea un reemplazo y compara slot y generación antes de resolver el GID anterior.

## Resultado esperado

Las comprobaciones confirman que un GID guardado resuelve a su entidad activa, que un reemplazo puede reutilizar un slot con una identidad nueva y que una referencia obsoleta deja de estar viva.

## Ejecutar este ejemplo

`pnpm build`

`node dist/examples/basics.js`

## Código fuente

[https://github.com/VitProg/forge-ecs/blob/main/examples/basics.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/basics.ts)

<details>
<summary>Código completo</summary>

A continuación aparece el código completo.

```typescript
import { component, createWorld } from '../src/index.js';

const Position = component(() => {
    return { x: 0 };
});
const ecs = createWorld();

ecs.types.component(Position);
ecs.initialize();

const first = ecs.newEntity()
    .set(Position, { x: 4 });
const savedGid = first.gid;

if (ecs.resolve(savedGid) !== first || !first.isAlive) {
    throw new Error('Entity GID did not resolve in its world');
}

first.destroy();
const replacement = ecs.newEntity()
    .set(Position, { x: 8 });

if (replacement.id !== first.id || replacement.generation === first.generation) {
    throw new Error('Reused entity slot did not advance generation');
}

if (ecs.resolve(savedGid) !== undefined || first.isAlive) {
    throw new Error('A stale GID or entity became live again');
}

ecs.dispose();
console.log('basics: typed registration, GID resolution, generation reuse');
```

</details>
