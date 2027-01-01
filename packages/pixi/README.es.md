# @forge-ecs/pixi

[Historial de cambios](CHANGELOG.es.md)

La versión 0.2.1 de `@forge-ecs/pixi` conecta entidades ForgeECS 0.5 con raíces `Container` y `Sprite` de PixiJS 8. Asigna un descriptor de fábrica a la entidad y la feature creará su raíz, sincronizará transformación y visibilidad, enviará solicitudes de selección con el puntero y limpiará el objeto junto con el ciclo de vida de la entidad. El paquete también expone un contexto runtime de render para integraciones de diagnóstico opcionales.

## Instalación

```sh
pnpm add @forge-ecs/core@^0.5 @forge-ecs/pixi@^0.2 pixi.js@^8
```

## Una vista en pocos pasos

Crea una aplicación Pixi y un world, y añade `createPixiFeature` antes de inicializarlo. La feature conecta las entidades con el contenedor padre elegido y lee de los componentes ECS la forma estándar de transformación 2D.

```ts
import { component, createWorld } from '@forge-ecs/core';
import { Application, Sprite, Texture } from 'pixi.js';
import { createPixiFeature, setPixiVisual } from '@forge-ecs/pixi';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const app = new Application();
const world = createWorld();

await app.init({ background: '#18202b' });
document.body.appendChild(app.canvas);

world.features.add(createPixiFeature({ parent: app.stage, position: Position }));
world.initialize();

const entity = world.newEntity()
    .set(Position, { x: 120, y: 80 });

setPixiVisual(entity, () => {
    const sprite = new Sprite(Texture.WHITE);

    sprite.anchor.set(0.5);
    sprite.width = 48;
    sprite.height = 48;

    return sprite;
});

app.ticker.add((ticker) => {
    const dt = ticker.deltaMS / 1000;

    world.update(dt);
    world.render(dt);
});

window.addEventListener('beforeunload', () => {
    world.dispose();
    app.destroy();
});
```

El descriptor `PixiVisual` es una fábrica. `PixiView` guarda la raíz activa que crea esa fábrica. Cada entidad debe tener su propia raíz sin conectar, aunque se pueden compartir texturas como `Texture.WHITE`. `PixiVisible` controla el dibujo y se considera activado cuando el componente no existe.

`position` debe proporcionar valores numéricos `x` e `y`. `rotation` es opcional y lee `angle` en radianes. `scale` también es opcional y lee `x` e `y`. Si la posición no está o no es válida, la raíz se oculta durante la sincronización. Usa `readTransform` si tus componentes tienen otra estructura. La creación y sincronización de vistas se ejecutan en `world.render(dt)` de forma predeterminada.

## Selección con el puntero

Picking está activado de forma predeterminada. La raíz de una entidad envía `PixiSelectionRequest` con un `EntityGID` exacto. El gesto predeterminado es `pointerdown`. Para exigir un tap, configura `selection: { gesture: { mode: 'tap' } }`. El mismo puntero debe bajar y subir dentro del umbral predeterminado de 5 píxeles CSS. La cancelación, la liberación fuera de la raíz y el arrastre suprimen la solicitud.

Para limpiar la selección, pasa un objeto interactivo a `selection.backgroundTarget`. Su propio gesto envía `PixiSelectionClearRequest` con un payload vacío. El adaptador no cambia `eventMode` ni `hitArea`, y un evento propagado desde un hijo no limpia la selección. La aplicación resuelve las solicitudes, conserva el estado seleccionado y gestiona la solicitud de limpieza. `picking: false` desactiva ambos tipos de solicitud.

## Ciclo de vida y propiedad

Eliminar `PixiView`, destruir la entidad, llamar a `world.reset()` o liberar el world quita la raíz y sus listeners del puntero. El contenedor padre y los recursos compartidos siguen siendo propiedad de la aplicación. La limpieza predeterminada destruye la raíz y sus hijos, pero conserva las texturas compartidas y sus fuentes. Pasa un callback `destroy` como tercer argumento de `setPixiVisual` si el modelo de la entidad posee recursos adicionales.

Las fábricas y raíces Pixi son objetos runtime, así que los snapshots no los restauran automáticamente. Para guardar y cargar, conserva un ID estable de prefab propiedad de la aplicación, elimina `PixiView` y `PixiVisual` antes de guardar y, tras cargar, busca la fábrica por ID y vuelve a llamar a `setPixiVisual`.

## API principal

- `createPixiFeature` añade la vinculación tipada de transformaciones y sistemas de ciclo de vida de vistas. Usa `position`, `rotation` y `scale` opcionales, o el modo explícito `readTransform`.
- `PixiVisual`, `PixiView` y `PixiVisible` describen la fábrica, la raíz activa y la visibilidad opcional.
- `setPixiVisual` asigna la fábrica de una entidad. `destroyPixiView` elimina su vista activa explícitamente.
- `PixiSelectionRequest` y `PixiSelectionClearRequest` son solicitudes. No poseen el estado de selección de la aplicación.
- `createPixiCreateSystem` y `createPixiSyncSystem` están disponibles para secuencias de sistemas personalizadas.
- `createPointerSelectionGesture` se exporta desde `@forge-ecs/pixi/pointer-selection`.

## Integración del contexto de render

`createPixiFeature` registra el recurso runtime `PixiRenderContexts`, propiedad del world. Cada `PixiRenderContext` describe el contenedor padre de la feature 2D, el reader de transformación, la búsqueda y enumeración de raíces activas, y el `renderer` PixiJS y callback `focusBounds(bounds)` opcionales, propiedad de la aplicación. Pasa `renderer` o `focusBounds` en las opciones de la feature si los necesita una integración de diagnóstico. El callback recibe `{ x, y, width, height }`. El adaptador no posee la cámara ni decide cómo encuadrar. El marcador symbol compartido `FORGE_RENDER_CONTEXTS` permite descubrir contextos entre adapters. Los contextos solo existen en runtime y quedan inactivos cuando se elimina el recurso propietario.

La guía de [PixiJS 2D](https://forge-ecs.vikbite.eu/pixi) incluye un recorrido completo, manejo de eventos y referencia de exportaciones. Consulta también el [código del ejemplo para navegador](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/examples/browser/main.ts).
