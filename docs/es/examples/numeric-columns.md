# Almacenamiento numérico y columnas directas

[← Volver a ejemplos](../examples.md)

## Objetivo

Usa `numericComponent`, `F32` e `I32`, y luego lee valores mediante `ref` y el callback `forEachColumns` de una consulta.

## Cómo funciona

1. Registra `Position` con campos `F32` y `Stats` con un campo `I32`.
2. Crea entidades coincidentes y modifica un campo numérico mediante `ref`.
3. Lee IDs y TypedArrays con `forEachColumns` y confirma que una escritura entera inválida se rechaza de forma atómica.

## Resultado esperado

Comprueba los valores de las columnas y los IDs de entidad, y confirma que se rechaza una escritura numérica fuera de rango en vez de alterar los datos silenciosamente.

## Ejecutar este ejemplo

`pnpm build`

`node dist/examples/numeric-columns.js`

## Código fuente

[https://github.com/VitProg/forge-ecs/blob/main/examples/numeric-columns.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/numeric-columns.ts)

<details>
<summary>Código completo</summary>

A continuación aparece el código completo.

```typescript
import { all, createWorld, F32, I32, numericComponent } from '../src/index.js';

const Position = numericComponent({ x: F32, y: F32 });
const Stats = numericComponent({ score: I32 });
const ecs = createWorld();

ecs.types.component(Position)
    .component(Stats);
ecs.initialize();
const a = ecs.newEntity()
    .set(Position, { x: 1, y: 2 })
    .set(Stats, { score: 4 });
const b = ecs.newEntity()
    .set(Position, { x: 3, y: 4 })
    .set(Stats, { score: 5 });

a.ref(Position).x += 2;
let idsSeen = 0;

ecs.query(all(Position, Stats))
    .forEachColumns((ids, positions, stats) => {
        for (const id of ids) {
            positions.x[id] += stats.score[id];
            idsSeen++;
        }
    });

if (idsSeen !== 2 || a.read(Position).x !== 7 || b.read(Position).x !== 8) {
    throw new Error('TypedArray column pass failed');
}

let invalidRejected = false;

try {
    a.set(Stats, { score: 1.5 });
} catch {
    invalidRejected = a.read(Stats).score === 4;
}

if (!invalidRejected) {
    throw new Error('Invalid integer column write was not atomic');
}

ecs.dispose();
console.log('numeric-columns: checked records and direct typed columns');
```

</details>
