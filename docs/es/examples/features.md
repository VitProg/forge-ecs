# Bootstrap de features

[← Volver a ejemplos](../examples.md)

## Objetivo

Define un descriptor de feature que registra un componente y un sistema de una sola ejecución durante el bootstrap.

## Cómo funciona

1. Define un descriptor con `createFeature` y registra el componente en `registerTypes`.
2. Registra un sistema call-once que crea una entidad usando ese componente.
3. Añade la feature al mundo y verifica el orden de bootstrap y que se crea una sola entidad.

## Resultado esperado

Comprueba que concluyen las fases compartidas de registro y que el sistema crea la entidad esperada exactamente una vez.

## Ejecutar este ejemplo

`pnpm dlx @forge-ecs/examples features`

## Código fuente

[https://github.com/VitProg/forge-ecs/blob/main/examples/features.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/features.ts)

::: details Código completo

```typescript
import { createFeature, component, createWorld } from '@forge-ecs/core';

const Started = component(() => {
    return { value: false };
});
const StartupFeature = createFeature({
    registerTypes(ecs) {
        ecs.types.component(Started);
    },
    registerSystems(ecs) {
        ecs.systems.addCallOnce((current) => {
            current.newEntity()
                .set(Started, { value: true });
        });
    },
});
const ecs = createWorld();

ecs.features.add(StartupFeature);
ecs.initialize();

if (
    ecs.query()
        .count() !== 1 ||
    !ecs.query()
        .first()
        ?.read(Started).value
) {
    throw new Error('Feature bootstrap did not register types before one-shot systems');
}

ecs.dispose();
console.log('features: shared bootstrap registration and call-once system');
```

:::
