# Registros repetidos de componentes

[← Volver a ejemplos](../examples.md)

## Objetivo

Registra un `multiComponent`, añade varios registros y prueba la eliminación ordenada y no ordenada.

## Cómo funciona

1. Registra `Inventory` como `multiComponent` y asígnalo a una entidad de bolsa.
2. Añade tres records y elimina uno sin conservar el orden.
3. Comprueba los valores compactados, rechaza un índice fuera de rango y limpia los records restantes.

## Resultado esperado

Las comprobaciones verifican la longitud activa y los valores conservados, y confirman que los índices inválidos se rechazan sin alterar inesperadamente la colección.

## Ejecutar este ejemplo

`pnpm build`

`node dist/examples/multi.js`

## Código fuente

[https://github.com/VitProg/forge-ecs/blob/main/examples/multi.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/multi.ts)

<details>
<summary>Código completo</summary>

A continuación aparece el código completo.

```typescript
import { createWorld, multiComponent } from '../src/index.js';

const Inventory = multiComponent(() => {
    return { item: '', count: 0 };
});
const ecs = createWorld();

ecs.types.multi(Inventory);
ecs.initialize();
const bag = ecs.newEntity()
    .multi(Inventory);

bag.add({ item: 'ore', count: 2 });
bag.add({ item: 'fuel', count: 1 });
bag.add({ item: 'map', count: 1 });
bag.remove(1, false);

if (bag.length !== 2 || bag.get(1).item !== 'map') {
    throw new Error('Unordered removal failed');
}

let boundsRejected = false;

try {
    bag.get(2);
} catch (error) {
    boundsRejected = error instanceof RangeError;
}

if (!boundsRejected || bag.values().length !== 2) {
    throw new Error('Multi bounds or values failed');
}

bag.clear();

if (Number(bag.length) !== 0) {
    throw new Error('Multi clear failed');
}

ecs.dispose();
console.log('multi: repeated records, unordered remove, bounds and clear');
```

</details>
