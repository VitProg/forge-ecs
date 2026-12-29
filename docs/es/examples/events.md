# Receptores de eventos independientes

[← Volver a ejemplos](../examples.md)

## Objetivo

Envía eventos tipados a varios receptores registrados en momentos distintos.

## Cómo funciona

1. Registra dos receptores del evento tipado `Damage`.
2. Envía el primer evento y consúmelo con el primer receptor.
3. Registra un receptor tardío, envía otro evento y compara el total de cada receptor.

## Resultado esperado

Los totales esperados confirman que cada receptor mantiene su propio cursor y que un receptor tardío observa los eventos enviados después de registrarse.

## Ejecutar este ejemplo

`pnpm build`

`node dist/examples/events.js`

## Código fuente

[https://github.com/VitProg/forge-ecs/blob/main/examples/events.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/events.ts)

<details>
<summary>Código completo</summary>

A continuación aparece el código completo.

```typescript
import { createWorld, event } from '../src/index.js';

const Damage = event<{ amount: number }>();
const ecs = createWorld();
const first = ecs.registerEventReceiver(Damage);
const second = ecs.registerEventReceiver(Damage);

ecs.sendEvent(Damage, { amount: 4 });
let firstTotal = 0;

first.forEach(({ value }) => {
    firstTotal += value.amount;
});
const late = ecs.registerEventReceiver(Damage);

ecs.sendEvent(Damage, { amount: 3 });
let secondTotal = 0;
let lateTotal = 0;

second.forEach(({ value }) => {
    secondTotal += value.amount;
});
late.forEach(({ value }) => {
    lateTotal += value.amount;
});

if (firstTotal !== 4 || secondTotal !== 7 || lateTotal !== 3) {
    throw new Error('Receiver cursors or late subscription failed');
}

first.dispose();
second.dispose();
late.dispose();
ecs.dispose();
console.log('events: independent cursors and late receiver starts at current tail');
```

</details>
