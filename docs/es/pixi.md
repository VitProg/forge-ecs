# Vistas ECS con Pixi

Conecta entidades ECS con objetos 2D de PixiJS. Los componentes y sistemas gestionan creación, transformación, visibilidad y eliminación; PixiView conserva una referencia directa a Container o Sprite.

## DevTools

Instala el inspector opcional con `pnpm add -D @forge-ecs/devtools @forge-ecs/devtools-pixi`. Conéctalo después de crear el mundo en desarrollo. La pestaña Scene permite inspeccionar vistas y posiciones del lote. Las integraciones 2D y 3D se detectan en el mundo.

```ts
if (import.meta.env.DEV) {
    const { attachDevtools } = await import('@forge-ecs/devtools-pixi');
    const connection = attachDevtools(ecs);

    import.meta.hot?.dispose(() => {
        connection.dispose();
    });
}
```

[DevTools](devtools.md) · [@forge-ecs/devtools-pixi](https://github.com/VitProg/forge-ecs-devtools/blob/main/packages/devtools-pixi/README.es.md)

## Instalación

```sh
pnpm add @forge-ecs/core @forge-ecs/pixi pixi.js
```

## Ejemplo

```ts
import { component, createWorld } from '@forge-ecs/core';
import { Container } from 'pixi.js';
import { createPixiFeature, PixiVisual } from '@forge-ecs/pixi';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const ecs = createWorld();
const stage = new Container();

ecs.types.component(Position);
ecs.addFeature(
    createPixiFeature({
        parent: stage,
        readTransform(entity) {
            const position = entity.tryGet(Position);

            return position ? { x: position.x, y: position.y } : undefined;
        },
    }),
);
ecs.initialize();
const actor = ecs.newEntity()
    .set(Position, { x: 30, y: 40 })
    .set(PixiVisual, {
        create() {
            return new Container();
        },
    });

ecs.render(0);
actor.destroy();
ecs.dispose();
```

## Cómo funciona

PixiVisual define la fábrica, PixiView contiene la referencia viva y PixiVisible controla la visibilidad. readTransform lee los componentes necesarios: Position y Rotation pueden ser componentes separados, normales o numéricos. Los sistemas usan ecs.render por defecto y siguen funcionando con la simulación en pausa.

## Responsabilidades y límites

Al eliminar el componente o la entidad, hacer reset o dispose, se liberan el objeto y sus listeners sin destruir las texturas compartidas. De forma predeterminada, la raíz visual solicita la selección en `pointerdown`. El gesto opcional de tap en `selection.gesture` requiere el mismo puntero y que el movimiento no supere el umbral en píxeles CSS. El arrastre, la cancelación y la liberación fuera del objeto suprimen la solicitud. El umbral predeterminado es de 5 píxeles CSS.

Configura un fondo interactivo explícito con `selection.backgroundTarget` para emitir `PixiSelectionClearRequest` al tocar ese objeto. `PixiSelectionRequest` contiene el GID exacto de la entidad, que la aplicación puede validar con `ecs.resolve`. Ambos eventos solo comunican solicitudes. La aplicación es propietaria del estado de selección y decide cómo aplicarlo o borrarlo. Las fábricas de modelos Pixi independientes están en otra biblioteca. La restauración automática de vistas desde snapshots aún no está implementada.

[Código del ejemplo](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/examples/minimal.ts).

## Ejemplo para navegador

La demo para navegador muestra la creación de Sprite, movimiento numérico, selección con el puntero, cambio de visibilidad y eliminación de entidades. Usa la `Texture.WHITE` compartida de PixiJS para mostrar que la limpieza de una entidad conserva la propiedad compartida de la textura. Desde la raíz del workspace, ejecuta:

```sh
pnpm --filter @forge-ecs/pixi example:browser
```

Abre `http://127.0.0.1:4178`. La entrada del navegador es [`main.ts`](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/examples/browser/main.ts). Para compilar el ejemplo de navegador para producción, ejecuta `pnpm --filter @forge-ecs/pixi example:browser:build`.

Si la pausa detiene ecs.update(), procese la selección en la fase de fotograma: un receptor explícito puede leerse desde un sistema render. Así se pueden seleccionar objetos con la simulación detenida.
