# Vistas 2D de PixiJS para ForgeECS

[Historial de cambios](changelog/pixi.md)

`@forge-ecs/pixi` conecta las entidades ForgeECS con raíces `Container` y `Sprite` de PixiJS 8. Para cada entidad con `PixiVisual`, el paquete crea una raíz, sincroniza su transformación y visibilidad con ECS, envía solicitudes de selección con el puntero y libera la vista junto con el ciclo de vida de la entidad.

Instala el paquete y sus dependencias peer desde la raíz del workspace:

```sh
pnpm add @forge-ecs/core@^0.5 @forge-ecs/pixi@^0.2 pixi.js@^8
```

## Las tres piezas de una vista

La entidad almacena un descriptor `PixiVisual`. Su callback `create` construye una raíz nueva y aún no conectada para esa entidad. Durante el render, la feature guarda la raíz activa y su callback de limpieza en `PixiView`. El componente opcional `PixiVisible` controla el dibujo. Si falta `PixiVisible`, la raíz está visible.

La fábrica es una receta, mientras que `PixiView.root` es un objeto runtime propiedad de una sola entidad. No devuelvas la misma raíz desde las fábricas de varias entidades. Las texturas se pueden compartir, las raíces del árbol de visualización deben ser independientes. La feature posee y destruye la raíz. La aplicación posee la instancia Pixi `Application`, el stage, las texturas compartidas y su propio estado de selección.

## Ejemplo completo

El ejemplo crea una aplicación Pixi, registra un enlace de posición y un tag de selección, añade un sprite, lo selecciona con un tap y limpia la selección al tocar el fondo del stage.

```ts
import { all, component, createFeature, createWorld, tag } from '@forge-ecs/core';
import { Application, Sprite, Texture } from 'pixi.js';
import {
    createPixiFeature,
    PixiSelectionClearRequest,
    PixiSelectionRequest,
    PixiVisible,
    setPixiVisual,
} from '@forge-ecs/pixi';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Selected = tag({ name: 'Selected' });
const app = new Application();
const world = createWorld();
const host = document.querySelector<HTMLElement>('#canvas');

if (!host) {
    throw new Error('Falta el elemento HTML #canvas.');
}

await app.init({ resizeTo: host, background: '#18202b' });
host.appendChild(app.canvas);

// Pixi necesita un stage interactivo con un área de impacto para el fondo.
app.stage.eventMode = 'static';
app.stage.hitArea = app.screen;

world.features.add(
    createFeature({
        registerTypes(ecs) {
            ecs.types.tag(Selected);
        },
    }),
);
world.features.add(
    createPixiFeature({
        parent: app.stage,
        position: Position,
        selection: {
            gesture: { mode: 'tap', movementThresholdPx: 5 },
            backgroundTarget: app.stage,
        },
    }),
);

function clearSelection() {
    world.query(all(Selected))
        .forEach((entity) => {
            return entity.delete(Selected);
        });
}

world.systems.addEventReceiver(PixiSelectionRequest, (request, ecs) => {
    clearSelection();
    const target = ecs.resolve(request.target);

    target?.setTag(Selected);
});
world.systems.addEventReceiver(PixiSelectionClearRequest, () => {
    clearSelection();
});

world.initialize();

const marker = world.newEntity()
    .set(Position, { x: 160, y: 120 });

setPixiVisual(marker, () => {
    const sprite = new Sprite(Texture.WHITE);

    sprite.anchor.set(0.5);
    sprite.width = 48;
    sprite.height = 48;
    sprite.tint = 0x66ccff;

    return sprite;
});
marker.set(PixiVisible, { visible: true });

app.ticker.add((ticker) => {
    const dt = Math.min(ticker.deltaMS / 1000, 0.05);

    world.update(dt);
    world.render(dt);
});

// Destruir la entidad libera su raíz. El dispose del mundo también elimina
// listeners del fondo. La aplicación Pixi sigue siendo propiedad de la app.
window.addEventListener('beforeunload', () => {
    marker.destroy();
    world.dispose();
    app.destroy();
});
```

El ejemplo presupone un elemento HTML como `<div id="canvas"></div>`. El modo interactivo y el área de impacto del stage convierten el fondo en un objetivo real. `backgroundTarget` señala ese objetivo, pero el adaptador no lo configura por su cuenta.

## Qué ocurre en cada frame

1. Añade `createPixiFeature` al world antes de `world.initialize()`.
2. Asigna `PixiVisual` a una entidad. En el siguiente render pass, la feature ejecuta su fábrica, conecta la raíz devuelta a `parent` y guarda esa raíz exacta en `PixiView`.
3. Llama a `world.update(dt)` para la lógica de simulación y a `world.render(dt)` para crear y sincronizar las vistas. La feature usa la fase de render de forma predeterminada.
4. La feature lee las transformaciones ECS y las aplica a las raíces creadas. Después de inicializar, llama a `world.render(0)` si quieres crear raíces sin avanzar el tiempo de simulación.
5. Destruye la entidad o elimina `PixiView` para liberar su raíz y listeners.

Con enlaces tipados, `position` es obligatorio y debe exponer valores numéricos finitos `x` e `y`. `rotation` es opcional y lee `angle` numérico en radianes. `scale` es opcional y lee `x` e `y` numéricos. Se admiten componentes normales y numéricos. Si la posición falta o no es válida, la vista se oculta durante la sincronización. `PixiVisible` también puede definir la visibilidad. Si tus datos tienen otra estructura, usa `readTransform(entity)` y devuelve `{ x, y, rotation?, scale? }` o `undefined`.

## La selección pertenece a la aplicación

Picking está activado de forma predeterminada. La raíz directa de una entidad envía `PixiSelectionRequest` con un `EntityGID` exacto. El gesto predeterminado es `pointerdown`. Para exigir un tap, configura `selection.gesture: { mode: 'tap' }`. El umbral predeterminado es de 5 píxeles CSS. La cancelación, la liberación fuera de la raíz o un movimiento superior al umbral suprimen la solicitud. `picking: false` desactiva solicitudes de entidades y del fondo.

Para limpiar la selección, pasa un objeto Pixi interactivo a `selection.backgroundTarget`. Su propio gesto envía el evento separado `PixiSelectionClearRequest`, con un payload vacío. El adaptador no cambia `eventMode` ni `hitArea` del objetivo. Un evento propagado desde un hijo no limpia la selección porque `event.target` sigue siendo el hijo.

Ambos eventos son solicitudes. No seleccionan, deseleccionan ni conservan entidades ECS. Resuelve `request.target` con el world actual, actualiza un componente o estado propiedad de la aplicación y gestiona por separado la solicitud de limpieza. En juegos pausados, procesa la solicitud en un receiver o una fase que continúe durante la pausa.

## Propiedad y limpieza

La fábrica debe devolver una raíz sin padre. La feature la conecta al contenedor y la guarda en `PixiView`. Eliminar `PixiView`, destruir su entidad, llamar a `world.reset()` o liberar el world elimina la raíz y sus listeners del puntero. El contenedor padre sigue siendo propiedad de la aplicación.

La limpieza predeterminada destruye la raíz y sus hijos, pero conserva las texturas compartidas y sus fuentes. Si una raíz posee recursos adicionales por instancia, pasa un callback `destroy` a `setPixiVisual`. El dueño actual conserva la responsabilidad de las texturas y demás recursos compartidos. Las fábricas que puedan fallar después de asignar parte del árbol pueden llamar a `scope.track(root, cleanup)` para que la feature libere las raíces registradas si se produce un error.

Las fábricas y los objetos Pixi son valores runtime. No se restauran automáticamente desde snapshots. Para guardar y cargar, conserva un ID estable de prefab propiedad de la aplicación, elimina `PixiView` y `PixiVisual` antes de guardar, y después de cargar resuelve el ID y llama a `setPixiVisual`. La feature crea la raíz durante un render pass posterior.

## Errores frecuentes

- Devolver el mismo `Container` o `Sprite` para varias entidades. Cada entidad necesita su propia raíz.
- Devolver una raíz que ya tiene padre. La fábrica debe devolver una raíz sin conectar.
- Esperar una solicitud de limpieza sin `selection.backgroundTarget` o sin modo interactivo y hit area en el fondo.
- Esperar que el adaptador actualice un componente `Selected`. Solo envía eventos; la selección pertenece a la aplicación.
- No registrar un tag o componente de aplicación mediante una feature antes de inicializar el world.
- Llamar solo a `world.update(dt)`. Los sistemas de vistas se ejecutan en `world.render(dt)` de forma predeterminada.
- Tratar `PixiVisual` como un modelo serializable. Contiene callbacks runtime; los snapshots necesitan un ID de la aplicación y una nueva vinculación.

## Integración del contexto de render (0.2.1)

`createPixiFeature` puede publicar el contexto de la vista 2D activa para integraciones de diagnóstico opcionales. Pasa el `renderer` de PixiJS si la integración necesita información del canvas. Pasa `focusBounds(bounds)` si la aplicación quiere delegar una solicitud explícita de encuadre a su propio controlador de cámara o viewport. El adaptador no crea ni controla una cámara.

El recurso del world `PixiRenderContexts` contiene valores runtime-only de tipo `PixiRenderContext`. El contexto describe el contenedor padre, el reader de transformación, el renderer y callback de foco opcionales, y funciones para buscar o enumerar raíces activas de entidades. `FORGE_RENDER_CONTEXTS` es un marcador symbol compartido para que las integraciones puedan descubrir contextos de render entre adapters. Los contextos no forman parte de snapshots y se marcan inactivos cuando se elimina el recurso propietario. Esta es una interfaz opcional de observación y mapeo de coordenadas; la feature normal sigue creando y sincronizando las vistas.

## API pública

| Exportación                                                        | Uso                                                                                                                                                                                    |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createPixiFeature(options)`                                       | Registra componentes de vista, eventos de selección y sistemas de creación/sincronización. Acepta enlaces tipados `position`/`rotation`/`scale` o el reader explícito `readTransform`. |
| `PixiVisual`, `PixiView`, `PixiVisible`                            | Componentes para los datos de fábrica, la raíz activa propiedad de la entidad y la visibilidad opcional.                                                                               |
| `setPixiVisual(entity, create, destroy?)`                          | Asigna la fábrica de modelo de la entidad y un callback opcional de limpieza por instancia.                                                                                            |
| `destroyPixiView(entity)`                                          | Elimina la vista mediante su ruta normal de limpieza.                                                                                                                                  |
| `PixiSelectionRequest`, `PixiSelectionClearRequest`                | Descriptores de evento para seleccionar un GID exacto y limpiar la selección propiedad de la aplicación.                                                                               |
| `createPixiCreateSystem`, `createPixiSyncSystem`                   | Fábricas de sistemas de bajo nivel para una secuencia ECS personalizada.                                                                                                               |
| `createPointerSelectionGesture`                                    | Helper compartido del subpath `@forge-ecs/pixi/pointer-selection`.                                                                                                                     |
| `PixiRenderContexts`, `PixiRenderContext`, `FORGE_RENDER_CONTEXTS` | Recurso runtime opcional, tipo de contexto 2D y marcador compartido de descubrimiento.                                                                                                 |

También se exportan los tipos `PixiFeatureOptions`, `PixiFeatureBaseOptions`, `PixiSelectionOptions`, `PixiVisualData`, `PixiViewData`, `PixiVisibleData`, `PixiSelectionRequestData`, `PixiSelectionClearRequestData`, `PixiTransform`, `PixiPosition2D`, `PixiRotation2D`, `PixiScale2D`, `PixiRenderContext`, `PixiCreationScope`, `PixiDisplayObject` y los tipos de selección con el puntero. `Container`, `Sprite` y `Renderer` se exportan solo para tipos. Consulta el [README del paquete](https://github.com/VitProg/forge-ecs/tree/main/packages/pixi#readme) y las [declaraciones fuente](https://github.com/VitProg/forge-ecs/tree/main/packages/pixi/src).

## Ejemplo para navegador

Desde la raíz del workspace, ejecuta `pnpm --filter @forge-ecs/pixi example:browser` y abre `http://127.0.0.1:4178`. El ejemplo muestra movimiento de entidades, cambios de visibilidad, selección con tap, limpieza con el fondo y eliminación. Crea el bundle de producción con `pnpm --filter @forge-ecs/pixi example:browser:build`.
