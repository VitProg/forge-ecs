# Errores de seguridad esperados

[← Volver a ejemplos](../examples.md)

## Objetivo

Prueba accesos a componentes inválidos, anidamiento de consultas y guards de mutación estructural.

## Cómo funciona

1. Crea una entidad sin un componente e intenta acceder a sus datos de forma inválida.
2. Prueba los casos de anidamiento de receivers y consultas que deben rechazarse.
3. Intenta una mutación estructural durante la iteración estable y captura cada error esperado del guard.

## Resultado esperado

Cada caso negativo tiene una comprobación explícita, así que el programa solo termina correctamente cuando la biblioteca rechaza la operación según el comportamiento de seguridad documentado.

## Ejecutar este ejemplo

`pnpm build`

`node dist/examples/contracts.js`

## Código fuente

[https://github.com/VitProg/forge-ecs/blob/main/examples/contracts.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/contracts.ts)

<details>
<summary>Código completo</summary>

A continuación aparece el código completo.

```typescript
import { all, component, createWorld, event } from '../src/index.js';

const Position = component(() => {
    return { x: 0 };
});
const Ping = event<{ value: number }>();
const ecs = createWorld();

ecs.types.component(Position);
ecs.initialize();
const entity = ecs.newEntity()
    .ensure(Position);
let absentRejected = false;

try {
    entity.ref(
        component(() => {
            return { x: 1 };
        }),
    );
} catch {
    absentRejected = true;
}

let nestedReceiverRejected = false;
const receiver = ecs.registerEventReceiver(Ping);

ecs.sendEvent(Ping, { value: 1 });
receiver.forEach(() => {
    try {
        receiver.forEach(() => {
            return undefined;
        });
    } catch {
        nestedReceiverRejected = true;
    }
});
let stableMutationRejected = false;

try {
    ecs.query(all(Position))
        .forEachStable(() => {
            ecs.newEntity();
        });
} catch {
    stableMutationRejected = true;
}

if (
    !absentRejected ||
    !nestedReceiverRejected ||
    !stableMutationRejected ||
    !entity.isAlive
) {
    throw new Error('Expected safety boundaries were not enforced');
}

receiver.dispose();
ecs.dispose();
console.log('contracts: missing component, nested receiver and stable mutation errors');
```

</details>
