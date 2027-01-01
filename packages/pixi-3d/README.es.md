# @forge-ecs/pixi-3d

[Historial de cambios](CHANGELOG.es.md)

`@forge-ecs/pixi-3d` conecta las entidades de ForgeECS con los objetos 3D de PixiJS. Los datos del juego permanecen en componentes ECS y el adaptador crea o actualiza raíces de escena PixiJS para las entidades visuales.

## Modelo mental

Una **entidad** representa un objeto del juego. Sus componentes guardan posición, rotación, escala y estado. `Pixi3DVisual` contiene una factory que crea un objeto gráfico para esa entidad. `Pixi3DView` es la referencia runtime al `Container3D` o `Mesh3D` creado. Los sistemas de la feature crean y sincronizan las vistas dentro del horario ECS.

El adaptador es propietario de cada raíz creada y de sus listeners. La aplicación sigue siendo propietaria del estado del juego, de la aplicación PixiJS host y de la geometría o los materiales compartidos entre raíces.

## Instalación

Los peer requirements son ForgeECS Core `^0.5.0`, PixiJS `^8.24.0` y `@pixi/3d` `^0.2.1`. El paquete usa `@forge-ecs/pixi` `^0.2.1` como dependencia.

```sh
pnpm add @forge-ecs/core@^0.5.0 @forge-ecs/pixi-3d@^0.2.1 pixi.js@^8.24.0 @pixi/3d@^0.2.1
```

## Primera escena

Una feature conecta componentes ECS con un `Container3D` parent. En este ejemplo, una posición lógica 2D se transforma en el plano del suelo. La factory del mesh puede usar la posición de la entidad mientras la aplicación host administra el canvas y el ciclo de renderizado.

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

`createPixi3DFeature` registra los descriptores de componente que recibe. Añade las features y después llama a `world.initialize()`. Puedes añadir el visual antes o después de inicializar. El siguiente paso de render crea la raíz y aplica la pose de la entidad. La geometría y el material del ejemplo son recursos compartidos propiedad de la aplicación, por lo que limpiar una vista no los destruye.

## Modos de transformación

Para datos 3D del mundo, enlaza un componente con campos numéricos `x`, `y` y `z`. Un componente de rotación opcional puede contener ángulos Euler XYZ en radianes o un quaternion con `x`, `y`, `z` y `w`. Un componente de escala opcional usa XYZ numérico y su valor predeterminado es `(1, 1, 1)`.

Para coordenadas lógicas 2D, usa un componente con `x` e `y` numéricos junto con `plane: 'xz'`. El adaptador transforma esos valores en X y Z mundiales. Un componente `height` opcional con un campo numérico homónimo proporciona la Y mundial. En modo planar, el componente de rotación contiene `angle` en radianes. `mapLogicalXYToWorldXZ` y `planarAngleToYaw` son helpers exportados para estas conversiones.

Se admiten componentes normales y numéricos de ForgeECS. El modo de enlaces tipados también admite descriptores del cuadro anterior mediante `previousPosition`, `previousRotation`, `previousScale` y `previousHeight`. Con ellos, `world.render(alpha)` proporciona el alpha de interpolación. Añade el tag `Pixi3DDynamic` a las entidades que deban sincronizarse en cada render. Las entidades estáticas se sincronizan al crearse y después de `markPixi3DDirty(entity)`.

Usa el modo de reader personalizado cuando los componentes de la aplicación no encajen con estas formas. Define juntos `readPose`, `getAlpha` y `mapPose`. `readPreviousPose` es opcional. `Pixi3DPose` describe la pose lógica y `Pixi3DWorldPosition` la posición transformada al espacio mundial.

## Visibilidad

Una vista es visible si la entidad no tiene `Pixi3DVisible`. `setPixi3DVisible(entity, false)` guarda la visibilidad y marca una vista estática para sincronización. Pasa `true` para mostrarla. En una entidad dinámica, la feature aplica la visibilidad durante la próxima sincronización de render.

## Contexto de renderizado en tiempo de ejecución

Al inicializar `createPixi3DFeature`, se registra un `Pixi3DRenderContext` en el recurso del mundo `Pixi3DRenderContexts`. Este contexto solo de ejecución expone el padre configurado, `View3D` y renderer opcionales, lectores de pose y funciones para consultar raíces y leases de batch activos. Sirve para integraciones como diagnósticos o herramientas de editor. Léelo del recurso del mundo mientras el mundo siga activo. Al reiniciarlo o eliminarlo, los contextos pasan a estar inactivos y no forman parte de los snapshots.

`Pixi3DFeatureOptions.focusBounds` es un callback opcional propiedad de la aplicación. Una integración puede llamarlo con `Pixi3DBounds` para solicitar el encuadre de cámara. El paquete no mueve ni configura la cámara. Proporciona explícitamente `view`, `renderer` y `focusBounds` cuando una integración los necesite.

## La aplicación es propietaria de la selección

De forma predeterminada, las raíces directas `Container3D` y `Mesh3D` solicitan selección en `pointerdown`. Para usar taps, define `selection.gesture` como `{ mode: 'tap', movementThresholdPx: 5 }`. El gesto debe comenzar y terminar con el mismo puntero y mantenerse dentro del umbral de movimiento en píxeles CSS. El arrastre, la cancelación y la liberación fuera de la raíz suprimen la solicitud.

Asigna un objeto de escena interactivo explícito a `selection.backgroundTarget` para recibir `Pixi3DSelectionClearRequest` al tocarlo. El adaptador no configura `eventMode` ni el área de hit del objeto. Un evento propagado desde un hijo no limpia la selección porque su target no es el fondo configurado.

`Pixi3DSelectionRequest` contiene el `EntityGID` exacto. El evento no selecciona ni conserva la entidad. Resuelve el GID y actualiza el estado de selección propiedad de la aplicación dentro de un event receiver. Procesa por separado la solicitud de limpieza. En `BatchedMesh3D`, el evento pointer no indica el índice de una instancia, por lo que el paquete no ofrece picking por slot.

## Limpieza y propiedad de recursos

Al eliminar `Pixi3DView`, una entidad, hacer reset o dispose del mundo, se quitan los listeners y se libera la raíz gráfica. `setPixi3DVisual(entity, create, destroy?)` instala el descriptor de factory. Su callback opcional `destroy` limpia recursos de esa instancia. La factory debe devolver una raíz sin parent.

`Pixi3DView` y `Pixi3DVisual` contienen referencias y funciones runtime. No se serializan. Para snapshots, guarda un identificador de prefab serializable propiedad de la aplicación. Antes de guardar, elimina los componentes runtime view y visual. Después de cargar, crea nuevos visuals desde el registry de factories de la aplicación. Los batch-slot leases también se deben volver a asignar.

La geometría, los materiales, las texturas y los batches compartidos siguen perteneciendo a su propietario. Eliminar una entidad libera solo su raíz o su lease de batch actual. Clonar el descriptor visual no copia una vista activa ni un batch lease.

## Batch slots

`Pixi3DBatchSlotPool` asigna leases con comprobación de generación para un `BatchedMesh3D`. Asigna un lease a una entidad con `setPixi3DBatchSlot`. La feature sincroniza los slots propios junto con las raíces directas. Libera el pool según la política de recursos de la aplicación host. Al eliminar una entidad se oculta y libera únicamente el lease que esa entidad posee en ese momento.

El lease ofrece operaciones protegidas de bajo nivel `setGeometry`, `setMatrix`, `setVisible` y `readSnapshot`. Pasa el GID propietario al operar sobre un lease asignado a una entidad. `readSnapshot` devuelve una copia de la matriz local del batch y el estado de visibilidad. Incluye la geometría solo si se estableció mediante ese lease. Las generaciones obsoletas y los propietarios que no coinciden se rechazan de forma segura.

```ts
const pool = createPixi3DBatchSlotPool(batch);
const lease = pool.allocate();

if (lease) {
    setPixi3DBatchSlot(actor, lease);
}
// Mantén el pool activo mientras se usen sus slots y luego llama a pool.dispose().
```

El batch, su geometría y su material siguen siendo recursos de la aplicación. El picking por batch-slot no está disponible porque el evento pointer no informa el índice de instancia.

## Problemas frecuentes

- La raíz no aparece o queda oculta si falta el componente de posición o si la factory devuelve un objeto gráfico que ya tiene otro parent.
- Un cambio de pose estática no aparece hasta llamar a `markPixi3DDirty(entity)`. Añade `Pixi3DDynamic` solo si hace falta sincronizar en cada render.
- Un tap en el fondo no limpia la selección si el target no es interactivo o su área de hit no cubre la superficie deseada. El adaptador no configura esas propiedades.
- `ecs.resolve(request.target)` no encuentra la entidad si la solicitud se procesa después de eliminarla. Valida siempre el GID al manejarlo.
- Este paquete no puede asignar un hit de `BatchedMesh3D` a una entidad ECS. Para seleccionar un slot se necesita un adaptador de hit-testing propiedad de la aplicación.

## Ejemplo para navegador

Desde la raíz del workspace, ejecuta:

```sh
corepack pnpm --filter @forge-ecs/pixi-3d example:browser
```

El ejemplo de desarrollo con Vite 8 requiere Node.js 24 y escucha en `http://127.0.0.1:4179`. Muestra movimiento, interpolación, visibilidad, selección, limpieza del fondo y eliminación. La entrada es [`main.ts`](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/examples/browser/main.ts). Compila el bundle de producción con `corepack pnpm --filter @forge-ecs/pixi-3d example:browser:build`.

## Referencia de la API pública

| Exportación                                                                                                                                        | Uso                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createPixi3DFeature(options: Pixi3DFeatureOptions)`                                                                                               | Crea una feature 3D tipada, planar `plane: 'xz'` o con reader personalizado. `Pixi3DReadPose` y `Pixi3DMapPose` describen callbacks personalizados.                                                                                                       |
| `Pixi3DVisual`, `Pixi3DView`, `Pixi3DVisible`, `Pixi3DDynamic`, `Pixi3DDirty`                                                                      | Componentes y tags para fábricas, raíces runtime, visibilidad, sincronización por render y sincronización dirty única. Helpers: `setPixi3DVisual`, `setPixi3DVisible` y `markPixi3DDirty`. `setPixi3DView` instala una raíz runtime de bajo nivel.        |
| `createPixi3DCreateSystem(...)`, `createPixi3DSyncSystem(...)`, `createPixi3DBatchSyncSystem(...)`                                                 | Fábricas de sistemas para crear raíces y sincronizar raíces directas y batch slots.                                                                                                                                                                       |
| `mapLogicalXYToWorldXZ`, `planarAngleToYaw`, `clampPixi3DAlpha`, `shortestYawDelta`, `interpolatePixi3DPose`                                       | Helpers de coordenadas e interpolación.                                                                                                                                                                                                                   |
| `Pixi3DSelectionRequest`, `Pixi3DSelectionClearRequest`, `Pixi3DSelectionRequestData`, `Pixi3DSelectionClearRequestData`, `Pixi3DSelectionOptions` | Descriptores de eventos de selección, contratos de payload y opciones de gesto/fondo.                                                                                                                                                                     |
| `Pixi3DBatchSlot`, `Pixi3DBatchSlotData`, `Pixi3DBatchSlotLease`, `Pixi3DBatchSlotPool`, `createPixi3DBatchSlotPool`, `setPixi3DBatchSlot`         | Componente, datos, lease, allocator y API de asignación de batch slots.                                                                                                                                                                                   |
| `Pixi3DRenderContexts`, `Pixi3DRenderContext`, `Pixi3DBounds`                                                                                      | Recurso runtime y contexto para integraciones que inspeccionan raíces activas, slots, el padre, renderer o view. Los contextos quedan inactivos al eliminar el recurso del mundo. `focusBounds` es un callback de cámara proporcionado por la aplicación. |

Las formas de pose son `Pixi3DPose`, `Pixi3DQuaternion`, `Pixi3DPosition`, `Pixi3DPlanarPosition`, `Pixi3DEulerRotation`, `Pixi3DPlanarRotation`, `Pixi3DScaleComponent`, `Pixi3DScale` y `Pixi3DWorldPosition`. Los tipos de fábrica son `Pixi3DFeatureOptions`, `Pixi3DVisualData`, `Pixi3DViewData`, `Pixi3DVisibleData` y `Pixi3DCreationScope`. `Pixi3DDisplayObject` equivale a `Container3D | Mesh3D`. El paquete reexporta como types `BatchedMesh3D`, `Container3D`, `Destroy3DOptions`, `Matrix4`, `Mesh3D` y `PointData3D`. Consulta las [declaraciones de la API](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/src/index.ts).

## Resaltado de diagnóstico opcional

El contexto de render expone el callback diferido `createInspectionHighlight`. Un contexto personalizado puede usar `createPixi3DInspectionHighlight(parent)`. Pase un nodo o una concesión de posición de lote vigente a `update` y llame a `clear` o `dispose` al terminar.

El contorno utiliza geometría ampliada con prueba de profundidad y una capa exterior suave. Comparte la geometría y conserva los materiales del juego. Para geometría plana, deformada, con orientación a cámara, con cizallamiento o materiales directos no compatibles, `update` devuelve false y permite usar un resaltado en pantalla.
