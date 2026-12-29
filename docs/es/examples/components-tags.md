# Componentes objeto y numéricos, tags

[← Volver a ejemplos](../examples.md)

## Objetivo

Muestra componentes objeto ordinarios, un componente numérico, `tag`, `setTag`, `hasAll`, `read` y `ref`.

## Cómo funciona

1. Registra `Profile` como objeto, `Position` numérico y `Selected` como tag de presencia.
2. Asigna los tres a una entidad y actualiza el perfil mediante `ref`.
3. Comprueba `hasAll` y `read`; después verifica que otra entidad informe ausencia con `tryGet` y `hasAny`.

## Resultado esperado

Verifica la mutación mediante una referencia, la presencia de un tag sin payload y el comportamiento de las búsquedas opcionales de componentes.

## Ejecutar este ejemplo

`pnpm build`

`node dist/examples/components-tags.js`

## Código fuente

[https://github.com/VitProg/forge-ecs/blob/main/examples/components-tags.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/components-tags.ts)

<details>
<summary>Código completo</summary>

A continuación aparece el código completo.

```typescript
import { all, component, createWorld, F32, numericComponent, tag } from '../src/index.js';

const Profile = component(() => {
    return { label: 'new', score: 0 };
});
const Position = numericComponent({ x: F32, y: F32 });
const Selected = tag();
const ecs = createWorld();

ecs.types.component(Profile)
    .component(Position)
    .tag(Selected);
ecs.initialize();

const entity = ecs.newEntity()
    .set(Profile, { label: 'pilot', score: 7 })
    .set(Position, { x: 3, y: 5 })
    .setTag(Selected);

entity.ref(Profile).score++;

if (!entity.hasAll(Profile, Position, Selected) || entity.read(Profile).score !== 8) {
    throw new Error('Object component or tag contract failed');
}

const absent = ecs.newEntity();

if (absent.tryGet(Profile) !== undefined || absent.hasAny(Selected, Profile)) {
    throw new Error('Absent component lookup failed');
}

ecs.dispose();
console.log('components-tags: object and numeric data, presence-only tag');
```

</details>
