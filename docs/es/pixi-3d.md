# Vistas Pixi 3D

[Historial de cambios](changelog/pixi-3d.md)

`@forge-ecs/pixi-3d` conecta las entidades de ForgeECS con objetos 3D de PixiJS. Los componentes ECS guardan los datos del juego. La feature crea una raíz Pixi desde la factory `Pixi3DVisual` de cada entidad visual y sincroniza esa raíz con sus datos.

## Instalación

Los peer requirements son ForgeECS Core `^0.5.0`, PixiJS `^8.24.0` y `@pixi/3d` `^0.2.1`. El paquete usa `@forge-ecs/pixi` `^0.2.1` como dependencia.

```sh
pnpm add @forge-ecs/core@^0.5.0 @forge-ecs/pixi-3d@^0.2.1 pixi.js@^8.24.0 @pixi/3d@^0.2.1
```

## Primera escena

El `Container3D` parent es el punto del árbol de escena Pixi donde la feature añade las raíces de las entidades. Este ejemplo enlaza una posición de dos números al plano del suelo. La factory crea un cubo visible.

```ts
import { component, createWorld } from '@forge-ecs/core';
import { CubeGeometry, FlatMaterial, Mesh3D, View3D } from '@pixi/3d';
import { createPixi3DFeature, Pixi3DVisual, setPixi3DVisual } from '@forge-ecs/pixi-3d';
import { Application } from 'pixi.js';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const world = createWorld();
const application = new Application();

await application.init();
document.body.appendChild(application.canvas);
const view = new View3D({ autoResize: true });

view.camera.position.set(8, 9, 12);
view.camera.lookAt({ x: 0, y: 0, z: 0 });
application.stage.addChild(view);
const geometry = new CubeGeometry();
const material = new FlatMaterial({ baseColor: '#49d5a4' });

world.features.add(
    createPixi3DFeature({
        parent: view.root,
        position: Position,
        plane: 'xz',
    }),
);
world.initialize();

const actor = world.newEntity()
    .set(Position, { x: 2, y: 3 });

setPixi3DVisual(actor, () => {
    return new Mesh3D({ geometry, material });
});
world.render(1);
actor.destroy();
world.dispose();
```

La feature registra los descriptores enlazados. Añade las features antes de `world.initialize()`. Puedes instalar el visual antes o después de inicializar. El siguiente paso de render crea la raíz y aplica la pose actual. La aplicación PixiJS host sigue siendo responsable del canvas y del ciclo de renderizado.

## Posición y movimiento

Para coordenadas 3D mundiales, enlaza un componente con `x`, `y` y `z` numéricos. La rotación opcional puede usar ángulos Euler XYZ en radianes o un quaternion. La escala opcional usa XYZ numérico y su valor predeterminado es `(1, 1, 1)`.

Para coordenadas lógicas 2D, enlaza un componente con `x` e `y` numéricos y configura `plane: 'xz'`. El puente los transforma en X y Z mundiales. Un componente `height` opcional proporciona Y mundial. En este modo, la rotación usa `angle` en radianes. `mapLogicalXYToWorldXZ` y `planarAngleToYaw` realizan estas conversiones.

Se admiten componentes normales y numéricos de ForgeECS. Para interpolar entre ticks de simulación, enlaza descriptores del cuadro anterior mediante `previousPosition`, `previousRotation`, `previousScale` o `previousHeight`. En el modo tipado, `world.render(alpha)` proporciona el alpha de interpolación. Añade `Pixi3DDynamic` para sincronizar la entidad en cada render. Las raíces estáticas se sincronizan al crearse y después de `markPixi3DDirty(entity)`.

Si los datos de la aplicación no encajan con las formas tipadas, usa juntos los callbacks personalizados `readPose`, `getAlpha` y `mapPose`. `readPreviousPose` es opcional. `Pixi3DPose` representa la pose lógica y `Pixi3DWorldPosition` la posición transformada al espacio mundial.

## Visibilidad

La raíz es visible cuando no hay un componente `Pixi3DVisible`. `setPixi3DVisible(entity, false)` guarda la visibilidad y marca una raíz estática para sincronización. Pasa `true` para mostrarla. Las raíces dinámicas aplican la visibilidad en la siguiente actualización de render.

## Contexto de renderizado en tiempo de ejecución

Después de inicializarse, `createPixi3DFeature` registra un `Pixi3DRenderContext` en el recurso del mundo `Pixi3DRenderContexts`. El contexto runtime expone el padre configurado, `View3D` y renderer opcionales, lectores de pose y funciones para consultar raíces y leases de batch activos. Sirve para integraciones como diagnósticos o herramientas de editor. Léelo del recurso del mundo mientras siga activo. Al reiniciar o eliminar el mundo, los contextos quedan inactivos y no son datos de snapshot.

El callback opcional `Pixi3DFeatureOptions.focusBounds` pertenece a la aplicación. Una integración puede llamarlo con `Pixi3DBounds` para solicitar el encuadre de cámara. El paquete no mueve ni configura la cámara. Proporciona `view`, `renderer` y `focusBounds` explícitamente si la integración los necesita.

## Selección

De forma predeterminada, las raíces directas `Container3D` y `Mesh3D` solicitan la selección en `pointerdown`. Para usar tap, configura `selection.gesture` como `{ mode: 'tap', movementThresholdPx: 5 }`. El gesto debe terminar con el mismo puntero y mantenerse dentro del umbral en píxeles CSS. El arrastre, la cancelación y la liberación fuera de la raíz suprimen la solicitud.

Configura un objeto interactivo explícito en `selection.backgroundTarget`. Un tap en ese objeto emite `Pixi3DSelectionClearRequest`. El adaptador no configura `eventMode` ni el área de hit. Un evento propagado desde un hijo no limpia la selección porque su target es distinto del fondo configurado.

`Pixi3DSelectionRequest` contiene el GID exacto de la entidad. Es una solicitud. La aplicación resuelve el GID y mantiene el estado de selección. `Pixi3DSelectionClearRequest` solicita por separado que se borre ese estado. El evento pointer público de `BatchedMesh3D` no expone el índice de una instancia, por lo que no se ofrece picking por slot.

## Limpieza y batch

Al eliminar `Pixi3DView`, una entidad, hacer reset o dispose del mundo, se quitan los listeners y se libera esa raíz. `setPixi3DVisual(entity, create, destroy?)` instala una factory. El callback opcional `destroy` limpia recursos de la instancia. La factory debe devolver una raíz sin parent.

`Pixi3DView` y `Pixi3DVisual` contienen referencias o funciones runtime. No se serializan. Para snapshots, guarda un ID de prefab serializable propiedad de la aplicación, elimina los componentes runtime antes de guardar y crea nuevos visuals desde el registry de factories de la aplicación después de cargar.

La geometría, los materiales, las texturas y los batches compartidos siguen siendo propiedad de la aplicación. Cada `Pixi3DBatchSlotPool` asigna leases con comprobación de generación para un `BatchedMesh3D`. Asigna un lease con `setPixi3DBatchSlot(entity, lease)`. Eliminar una entidad oculta y libera solo su lease actual. La feature sincroniza los batch slots o puedes usar `createPixi3DBatchSyncSystem` en un pipeline personalizado.

El lease también ofrece operaciones protegidas de bajo nivel `setGeometry`, `setMatrix`, `setVisible` y `readSnapshot`. Pasa el GID propietario al usar un lease de entidad. `readSnapshot` devuelve una copia de la matriz local del batch y el estado de visibilidad. Incluye la geometría solo si se estableció mediante ese lease. Las generaciones obsoletas y los propietarios que no coinciden se rechazan de forma segura.

```ts
const pool = createPixi3DBatchSlotPool(batch);
const lease = pool.allocate();

if (lease) {
    setPixi3DBatchSlot(actor, lease);
}
// Conserva el pool mientras se usen sus slots y luego llama a pool.dispose().
```

Este paquete no puede asignar un hit de batch a una entidad ECS, ya que el evento no informa del índice de instancia.

## Problemas frecuentes

- La raíz queda oculta si falta el componente de posición enlazado. Comprueba el descriptor y los componentes de la entidad.
- Un cambio de pose estática requiere `markPixi3DDirty(entity)`. Usa `Pixi3DDynamic` cuando necesites sincronizar en cada render.
- Para borrar la selección al tocar el fondo, el target debe ser interactivo y tener un área de hit adecuada. El adaptador no configura esas propiedades.
- Valida cada GID al manejar la solicitud. La entidad podría haberse eliminado después de emitir el evento.
- Un hit de `BatchedMesh3D` no identifica un slot. Para seleccionarlo hace falta un adaptador de hit-testing propiedad de la aplicación.

## Ejemplo para navegador

Desde la raíz del workspace, ejecuta `corepack pnpm --filter @forge-ecs/pixi-3d example:browser`. El ejemplo de desarrollo con Vite 8 requiere Node.js 24 y escucha en `http://127.0.0.1:4179`. Muestra movimiento, interpolación, visibilidad, selección, limpieza del fondo y eliminación. Consulta [`main.ts`](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/examples/browser/main.ts). Compila el bundle de producción con `corepack pnpm --filter @forge-ecs/pixi-3d example:browser:build`.

## Referencia de la API pública

| API                                                                                                                                                | Contrato                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createPixi3DFeature(options: Pixi3DFeatureOptions)`                                                                                               | Crea una feature tipada 3D, planar o con reader personalizado. `Pixi3DReadPose` y `Pixi3DMapPose` describen callbacks personalizados.                                                                                                                     |
| `Pixi3DVisual`, `Pixi3DView`, `Pixi3DVisible`, `Pixi3DDynamic`, `Pixi3DDirty`                                                                      | Componentes y tags para datos de factory, raíces runtime, visibilidad, sincronización por render y sincronización dirty. Helpers: `setPixi3DVisual`, `setPixi3DVisible` y `markPixi3DDirty`. `setPixi3DView` instala una raíz directamente.               |
| `createPixi3DCreateSystem(...)`, `createPixi3DSyncSystem(...)`, `createPixi3DBatchSyncSystem(...)`                                                 | Fábricas de sistemas para crear raíces directas y sincronizar raíces o batch slots.                                                                                                                                                                       |
| `mapLogicalXYToWorldXZ`, `planarAngleToYaw`, `clampPixi3DAlpha`, `shortestYawDelta`, `interpolatePixi3DPose`                                       | Helpers de coordenadas e interpolación.                                                                                                                                                                                                                   |
| `Pixi3DSelectionRequest`, `Pixi3DSelectionClearRequest`, `Pixi3DSelectionRequestData`, `Pixi3DSelectionClearRequestData`, `Pixi3DSelectionOptions` | Descriptores de evento de selección, payload y opciones de gesto/fondo.                                                                                                                                                                                   |
| `Pixi3DBatchSlot`, `Pixi3DBatchSlotData`, `Pixi3DBatchSlotLease`, `Pixi3DBatchSlotPool`, `createPixi3DBatchSlotPool`, `setPixi3DBatchSlot`         | Componente, datos, lease, allocator y API de asignación de batch slots.                                                                                                                                                                                   |
| `Pixi3DRenderContexts`, `Pixi3DRenderContext`, `Pixi3DBounds`                                                                                      | Recurso runtime y contexto para integraciones que inspeccionan raíces activas, slots, el padre, renderer o view. Los contextos quedan inactivos al eliminar el recurso del mundo. `focusBounds` es un callback de cámara proporcionado por la aplicación. |

Las formas de pose son `Pixi3DPose`, `Pixi3DQuaternion`, `Pixi3DPosition`, `Pixi3DPlanarPosition`, `Pixi3DEulerRotation`, `Pixi3DPlanarRotation`, `Pixi3DScaleComponent`, `Pixi3DScale` y `Pixi3DWorldPosition`. Otros tipos exportados incluyen `Pixi3DVisualData`, `Pixi3DViewData`, `Pixi3DVisibleData`, `Pixi3DCreationScope`, `Pixi3DDisplayObject` y `Pixi3DBatchSlotData`. El paquete reexporta como types `BatchedMesh3D`, `Container3D`, `Destroy3DOptions`, `Matrix4`, `Mesh3D` y `PointData3D`. Consulta las [declaraciones de la API](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/src/index.ts).
