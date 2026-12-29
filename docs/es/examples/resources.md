# Recursos propios y prestados

[← Volver a ejemplos](../examples.md)

## Objetivo

Registra recursos con callbacks de ciclo de vida y muestra valores propios, aliases prestados, reemplazo, eliminación y reset del mundo.

## Cómo funciona

1. Define recursos propios y prestados con callbacks de ciclo de vida distintos.
2. Registra ambos y modifica el objeto prestado del host a través del mundo.
3. Elimina el valor propio, reinicia el mundo y compara callbacks para confirmar que el alias prestado sigue siendo del host.

## Resultado esperado

Los contadores confirman que ForgeECS limpia los valores de su propiedad, mientras que el servicio prestado del host permanece bajo la responsabilidad del host.

## Ejecutar este ejemplo

`pnpm build`

`node dist/examples/resources.js`

## Código fuente

[https://github.com/VitProg/forge-ecs/blob/main/examples/resources.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/resources.ts)

<details>
<summary>Código completo</summary>

A continuación aparece el código completo.

```typescript
import { createWorld, resource } from '../src/index.js';

let opened = 0;
let closed = 0;
const owned = resource<{ label: string }>({
    onAdd: () => {
        opened++;
    },
    onDelete: () => {
        closed++;
    },
});
let borrowedReleased = 0;
const borrowed = resource<{ count: number }>({
    onDelete: () => {
        borrowedReleased++;
    },
});
const hostService = { count: 3 };
const ecs = createWorld();

ecs.setResource(owned, { label: 'audio' });
ecs.setResource(borrowed, hostService, false);
ecs.initialize();
ecs.getResource(borrowed).count++;

if (ecs.tryGetResource(borrowed) !== hostService || hostService.count !== 4) {
    throw new Error('Borrowed resource alias was copied');
}

if (!ecs.deleteResource(owned) || closed !== 1 || ecs.deleteResource(owned)) {
    throw new Error('Owned resource cleanup contract failed');
}

ecs.reset();

if (ecs.getResource(borrowed) !== hostService) {
    throw new Error('Reset removed a resource');
}

ecs.dispose();

if (opened !== 1 || closed !== 1 || borrowedReleased !== 0) {
    throw new Error('Owned and borrowed resource lifecycles were not distinguished');
}

console.log('resources: owned lifecycle, borrowed alias and reset semantics');
```

</details>
