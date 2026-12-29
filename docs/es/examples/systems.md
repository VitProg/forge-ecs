# Ciclo de vida, etapas y programación

[← Volver a ejemplos](../examples.md)

## Objetivo

Usa factories de sistemas y el gestor para mostrar la inicialización, etapas controladas por el host, el orden y las tareas limitadas por frecuencia.

## Cómo funciona

1. Registra callbacks para update, fixed, late y render, y anota su orden.
2. Crea un sistema con hooks de ciclo de vida y trabajo limitado por frecuencia.
3. Ejecuta etapas controladas por el host con tiempos concretos y comprueba orden, cantidad y estado final.

## Resultado esperado

Las comprobaciones registran el orden de callbacks y la cantidad de actualizaciones, haciendo visible el comportamiento sin un motor anfitrión.

## Ejecutar este ejemplo

`pnpm build`

`node dist/examples/systems.js`

## Código fuente

[https://github.com/VitProg/forge-ecs/blob/main/examples/systems.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/systems.ts)

<details>
<summary>Código completo</summary>

A continuación aparece el código completo.

```typescript
import { all, component, createSystem, createWorld } from '../src/index.js';

const Counter = component(() => {
    return { value: 0 };
});
const ecs = createWorld();

ecs.types.component(Counter);
const order: string[] = [];
const entity = ecs.newEntity()
    .ensure(Counter);

ecs.systems.addFixed(() => {
    order.push('fixed');
});
ecs.systems.addLate(() => {
    order.push('late');
});
ecs.systems.addRender(() => {
    order.push('render');
});
ecs.systems.addUpdate(
    createSystem({
        init() {
            order.push('init');
        },
        update(dt, world) {
            world.query(all(Counter))
                .forEachStableComponents((counter) => {
                    counter.value += dt;
                });
            order.push('update');
        },
        destroy() {
            order.push('destroy');
        },
    }),
);
let elapsed = 0;

ecs.systems.addRateLimitedUpdate(2, (dt) => {
    elapsed += dt;
});
ecs.initialize();
ecs.fixed(0.1);
ecs.late(0.01);
ecs.update(0.25);
ecs.update(0.25);
ecs.render(0.01);
const finalValue = entity.read(Counter).value;

ecs.dispose();

if (
    finalValue !== 0.5 ||
    elapsed !== 0.5 ||
    order.join(',') !== 'init,fixed,late,update,update,render,destroy'
) {
    throw new Error('System stages, rate limiter, or lifecycle order failed');
}

console.log('systems: lifecycle, stages, ordering and rate-limited elapsed time');
```

</details>
