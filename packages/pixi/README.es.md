# @forge-ecs/pixi

La versión 0.2.1 de `@forge-ecs/pixi` conecta las entidades de ForgeECS con los árboles de visualización de PixiJS 8 y está dirigida a `@forge-ecs/core` 0.5. Proporciona referencias tipadas a vistas por entidad, fábricas de modelos, sincronización de visibilidad y transformaciones, solicitudes de selección con el puntero y limpieza al eliminar componentes, destruir entidades, reiniciar o liberar el mundo.

## Inicio rápido

```ts
import { Container } from 'pixi.js';
import { component, createWorld } from '@forge-ecs/core';
import { createPixiFeature, PixiVisual, setPixiVisual } from '@forge-ecs/pixi';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Rotation = component(() => {
    return { angle: 0 };
});
const stage = new Container();
const world = createWorld();

world.types.component(Position)
    .component(Rotation);
world.features.add(
    createPixiFeature({
        parent: stage,
        position: Position,
        rotation: Rotation,
    }),
);
world.initialize();
setPixiVisual(
    world.newEntity()
        .set(Position, { x: 10, y: 20 }),
    () => {
        return new Container();
    },
);
world.render(1 / 60);
```

Un valor `PixiVisual` contiene una fábrica para el modelo de una entidad. `PixiView` guarda el `Container` o `Sprite` real. `PixiVisible` puede sobrescribir la visibilidad y, si falta, la vista se considera visible. La API principal vincula `position` a un componente con valores numéricos `x` e `y`; los componentes opcionales `rotation` y `scale` usan `angle` numérico en radianes y `x`/`y`, respectivamente. Se admiten componentes normales y numéricos. La feature registra los descriptores recibidos y oculta una vista cuando falta el componente de posición. `readTransform` sigue disponible como modo explícito de reader personalizado para aplicaciones con otra estructura de transformación.

Cada feature recibe su contenedor padre al componerla. Usa instancias de feature y árboles stage separados para mundos distintos. La limpieza predeterminada separa y destruye la raíz y sus elementos hijos, conservando las texturas y sus fuentes. El callback `PixiVisual.destroy` puede liberar recursos de una instancia. El propietario se encarga de las texturas, geometrías y demás recursos compartidos. Si una fábrica puede fallar después de asignar parte del árbol, llama a `scope.track(root, cleanup)` en cuanto exista la raíz. El scope libera las raíces registradas si la fábrica falla antes de devolverlas y evita limpiar dos veces raíces y árboles anidados.

## Selección con el puntero

La selección está activada de forma predeterminada. Cada root recibe `eventMode = 'static'` y envía `PixiSelectionRequest` con su `EntityGID` exacto e inmutable. `selection.gesture` usa `pointerdown` de forma predeterminada para seleccionar inmediatamente. Para seleccionar con tap, configura `selection: { gesture: { mode: 'tap', movementThresholdPx: 5 } }`. El tracker compartido requiere que el mismo pointer baje y suba, suprime cancelaciones y liberaciones fuera del root, y bloquea el gesto si supera el umbral en píxeles CSS.

Para limpiar la selección al tocar el fondo, pasa un objeto interactivo en `selection.backgroundTarget`. El adaptador envía un evento separado `PixiSelectionClearRequest` cuando recibe su propio gesto. No cambia su `eventMode` ni `hitArea`. Un evento propagado desde un hijo no limpia la selección porque su `event.target` es el hijo. `PixiSelectionRequest.target` siempre contiene el `EntityGID` exacto. La aplicación resuelve el GID, conserva el estado de selección y procesa por separado la solicitud de limpieza. Al eliminar `PixiView`, se quitan sus listeners. `picking: false` desactiva solicitudes de roots y del fondo.

`PixiSelectionRequest` es un descriptor de evento. No es un componente de selección y no conserva modelos ni entidades. La aplicación decide qué significa la selección.

## Ejemplo para navegador

El ejemplo para navegador muestra la creación de `Sprite`, el movimiento numérico, la selección con el puntero, el cambio de visibilidad y la eliminación de entidades. Usa `Texture.WHITE` compartida de PixiJS para mostrar que la limpieza de una entidad conserva la propiedad compartida de la textura.

```sh
pnpm --filter @forge-ecs/pixi example:browser
```

Abre `http://127.0.0.1:4178`. Vite 8 requiere Node 20.19+ o 22.12+. El runtime Pixi del paquete es independiente de Vite.

Para comprobar el bundle de producción, ejecuta `pnpm --filter @forge-ecs/pixi example:browser:build`.

## Snapshots y ciclo de vida

Las raíces Pixi, los listeners del puntero y las funciones de fábrica son datos de ejecución. Guarda un componente serializable de ID de prefab, propiedad de la aplicación y con un ID estable, en cada entidad visual. Antes de guardar, elimina `PixiView` y `PixiVisual` para que la limpieza de la vista separe las raíces y quite los listeners, y después llama a `world.save()`. Tras `world.load(snapshot)`, consulta los IDs de prefab, busca la fábrica correspondiente en el registro de la aplicación y asigna un nuevo `PixiVisual` con `setPixiVisual`. El sistema de creación de la fase de render crea las raíces en la siguiente llamada a `world.render(0)`. Las texturas compartidas siguen siendo propiedad de la aplicación y sobreviven a la limpieza de la vista. `examples/minimal.ts` demuestra esta secuencia explícita de guardado, carga y nueva vinculación. La rehidratación la gestiona la aplicación y no es una restauración universal automática.

Los métodos Core `clone()` y `copyFrom()` de una entidad copian el descriptor lógico `PixiVisual`, mientras que la política de clonación de `PixiView` devuelve una referencia de ejecución vacía. Después, el sistema de creación de la fase de render crea una raíz separada para la entidad copiada. Eliminar esa copia libera solo su raíz y mantiene intacta la vista de la entidad original.

`onDelete` del componente Core limpia recursos cuando se elimina el componente directamente, se destruye una entidad, se llama a `World.reset()` o a `World.dispose()`. También se ejecuta la limpieza si la creación termina correctamente, pero falla la conexión al padre o la instalación del componente. La fábrica debe devolver una raíz aún no conectada. Si se intenta reutilizar una raíz ya conectada para otra entidad, se produce un error y la primera vista permanece intacta. Si falla el callback personalizado `PixiVisual.destroy`, el paquete intenta ejecutar la destrucción predeterminada de Pixi y luego comunica un error agregado de limpieza.

De forma predeterminada, el sistema usa la fase de render del mundo. Configura `phase: 'update'` y `order` para usar otra secuencia. También se exportan `createPixiCreateSystem` y `createPixiSyncSystem` para pipelines personalizados.

## Comprobaciones locales

```sh
pnpm --filter @forge-ecs/pixi typecheck
pnpm --filter @forge-ecs/pixi test
pnpm --filter @forge-ecs/pixi example
pnpm --filter @forge-ecs/pixi example:browser:build
```

## Diagnóstico de renderizado

Las funcionalidades exponen contextos de ejecución del mundo mediante `PixiRenderContexts` / `Pixi3DRenderContexts`. Pase `renderer` para la selección en pantalla y `view` para la proyección de cámara 3D. `focusBounds` delega el encuadre explícito al controlador de cámara o viewport de la aplicación. Los contextos son temporales y se desactivan al liberar el mundo. La [integración opcional de Pixi DevTools](https://www.npmjs.com/package/@forge-ecs/devtools-pixi) los descubre sin cambiar el renderizado.
