# Filtros y recorridos de consultas

[← Volver a ejemplos](../examples.md)

## Objetivo

Combina `all`, `any`, `none`, `not`, `or` y `where` con operaciones terminales y recorridos por callback o iterador.

## Cómo funciona

1. Crea entidades con distintas combinaciones de `Position`, `Velocity` y `Dead`.
2. Combina `all`, `any`, `none`, `not`, `or` y `where`, y comprueba coincidencias y resultados terminales.
3. Lee coincidencias con callbacks e iteradores y después prueba una mutación estructural dentro de `forEachStable`.

## Resultado esperado

Comprueba qué entidades coinciden y muestra que un recorrido estable rechaza cambios estructurales, mientras que las lecturas y actualizaciones de campos permitidas conservan el contrato de la consulta.

## Ejecutar este ejemplo

`pnpm build`

`node dist/examples/queries.js`

## Código fuente

[https://github.com/VitProg/forge-ecs/blob/main/examples/queries.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/queries.ts)

<details>
<summary>Código completo</summary>

A continuación aparece el código completo.

```typescript
import { all, any, component, createWorld, none, not, or, tag } from '../src/index.js';

const Position = component(() => {
    return { x: 0 };
});
const Velocity = component(() => {
    return { x: 0 };
});
const Dead = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity)
    .tag(Dead);
ecs.initialize();
const moving = ecs.newEntity()
    .set(Position, { x: 2 })
    .set(Velocity, { x: 1 });

ecs.newEntity()
    .set(Position, { x: 5 })
    .setTag(Dead);
ecs.newEntity()
    .set(Velocity, { x: 3 });

const activeMoving = ecs.query(all(Position, Velocity), none(Dead), any(Velocity));

if (
    activeMoving.count() !== 1 ||
    activeMoving.one() !== moving ||
    !activeMoving.contains(moving)
) {
    throw new Error('Presence filters or query terminals failed');
}

let total = 0;

activeMoving.forEachEntityComponents((entity, position, velocity) => {
    total += position.x + velocity.x;

    if (entity !== moving) {
        throw new Error('Entity/component callback mismatch');
    }
});
let stableValue = 0;

activeMoving.forEachStableEntityComponents((entity, position, velocity) => {
    if (entity !== moving) {
        throw new Error('Stable entity/component callback mismatch');
    }

    position.x += velocity.x;
    stableValue = position.x;
});
const componentTuples = [...activeMoving.iterateComponents()];
let directValue = 0;

activeMoving.forEachComponents((position, velocity) => {
    directValue = position.x + velocity.x;
});
const expression = ecs.query(or(all(Position), all(Velocity)), not(all(Dead)))
    .where((entity) => {
        return entity.id !== moving.id;
    });

if (
    total !== 3 ||
    stableValue !== 3 ||
    directValue !== 4 ||
    componentTuples.length !== 1 ||
    expression.count() !== 1 ||
    [...activeMoving].length !== 1 ||
    !activeMoving.any() ||
    activeMoving.first() !== moving
) {
    throw new Error('Logical filters, callbacks, terminals, or iterators failed');
}

let structuralGuardWorked = false;

try {
    activeMoving.forEachStable((entity) => {
        return entity.destroy();
    });
} catch {
    structuralGuardWorked = moving.isAlive;
}

if (!structuralGuardWorked) {
    throw new Error('Stable iteration allowed structural mutation');
}

ecs.dispose();
console.log('queries: filters, where, terminals, callbacks, iterator, stable guard');
```

</details>
