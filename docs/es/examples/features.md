# Bootstrap de features

[← Volver a ejemplos](../examples.md)

## Objetivo

Define una implementación de `FeatureBase` que registra un componente y un sistema de una sola ejecución durante el bootstrap.

## Cómo funciona

1. Implementa una `FeatureBase` que registra un componente en `registerTypes`.
2. Registra un sistema call-once que crea una entidad usando ese componente.
3. Añade la feature al mundo y verifica el orden de bootstrap y que se crea una sola entidad.

## Resultado esperado

Comprueba que concluyen las fases compartidas de registro y que el sistema crea la entidad esperada exactamente una vez.

## Ejecutar este ejemplo

`pnpm build`

`node dist/examples/features.js`

## Código fuente

[https://github.com/VitProg/forge-ecs/blob/main/examples/features.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/features.ts)

<details>
<summary>Código completo</summary>

A continuación aparece el código completo.

```typescript
import { FeatureBase, component, createWorld } from '../src/index.js';
import type { World } from '../src/index.js';

const Started = component(() => {
    return { value: false };
});

class StartupFeature extends FeatureBase {
    override registerTypes(world: World): void {
        world.types.component(Started);
    }

    override registerSystems(world: World): void {
        world.systems.addCallOnce((current) => {
            current.newEntity()
                .set(Started, { value: true });
        });
    }
}
const ecs = createWorld();

ecs.features.add(new StartupFeature());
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

</details>
