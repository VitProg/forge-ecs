# @forge-ecs/pixi-3d

La versión 0.2.1 conecta ForgeECS con PixiJS 3D y usa `@forge-ecs/core` 0.5, `@forge-ecs/pixi` 0.2 y `@pixi/3d` 0.2.1 con PixiJS 8.

Este paquete integra ForgeECS con escenas PixiJS 3D mediante vistas tipadas y sincronización de ciclo de vida. Requiere `@forge-ecs/core` 0.5, `@pixi/3d` 0.2.1 y PixiJS 8.

## Roots 3D directos

La API principal enlaza directamente los componentes de la aplicación. Una posición 3D tiene `x`, `y`, `z` numéricos. La rotación puede contener Euler XYZ en radianes o un quaternion con `x`, `y`, `z`, `w`. El componente scale usa XYZ y toma `(1, 1, 1)` por defecto.

```ts
createPixi3DFeature({ parent, position: Position3D, rotation: Rotation3D });
```

Para coordenadas lógicas 2D, usa `position: Position2D` junto con `plane: 'xz'`. Los valores `x`, `y` numéricos se mapean a X y Z mundiales. Un componente `height` opcional con campo numérico homónimo define Y mundial. En este modo, rotation contiene `angle` en radianes y se convierte a yaw del engine para modelos orientados hacia +X local. Los componentes pueden ser normales o numeric. `previousPosition`, `previousRotation`, `previousScale` y `previousHeight` enlazan valores del cuadro anterior para interpolación con el alpha de `world.render(alpha)`. El modo custom con `readPose`, `getAlpha` y `mapPose` sigue siendo una opción mutuamente excluyente.

`mapLogicalXYToWorldXZ` lleva el plano lógico XY al plano mundial XZ y usa `height` como Y mundial. Para un modelo orientado hacia +X local, `planarAngleToYaw(angle)` convierte el rumbo lógico XY a yaw mundial Pixi. Si ya proporcionas un yaw del engine, pásalo sin otra conversión.

`Pixi3DVisual.create(entity, scope)` devuelve un `Container3D` o `Mesh3D` sin parent. `scope.track` registra roots parciales para limpiarlos si falla la factory. Cada root pertenece a una entidad ECS. Al eliminar `Pixi3DView` se separa y destruye el instance, conservando geometry, material y texture compartidos. Core copia el descriptor visual lógico durante `clone()` y `copyFrom()`, mientras que el clone hook de `Pixi3DView` devuelve una referencia runtime vacía. En el siguiente render, la factory crea un root independiente para la copia. Los leases de batch slot no se copian y deben asignarse por separado.

Los roots estáticos se sincronizan al crearse y después de `markPixi3DDirty`. `setPixi3DVisible` cambia la visibilidad y marca el root para sincronización. Añade la etiqueta `Pixi3DDynamic` para sincronizar la pose en cada render. Yaw se interpola por el arco angular más corto y quaternion usa interpolación esférica.

## Picking y selección

El picking de roots directos está activado de forma predeterminada. Cada root recibe Pixi 3D `eventMode = 'static'` y envía `Pixi3DSelectionRequest` con su `EntityGID` exacto, incluidos world, epoch, id y generation. `selection.gesture` usa `pointerdown` de forma predeterminada para seleccionar de inmediato. Para un tap configura `selection: { gesture: { mode: 'tap', movementThresholdPx: 5 } }`. El tracker compartido requiere que el mismo pointer baje y suba, suprime cancelaciones y liberaciones fuera del root, y bloquea el gesto si supera el umbral en píxeles CSS.

Pasa un objeto 3D interactivo en `selection.backgroundTarget` para recibir el evento separado `Pixi3DSelectionClearRequest` con su propio gesto. El adaptador no cambia `eventMode` ni el área de hit del objeto. Un evento propagado desde un hijo no limpia la selección porque el target 3D es el hijo. `Pixi3DSelectionRequest.target` siempre contiene el `EntityGID` exacto. La aplicación resuelve el GID, conserva el estado de selección y procesa la limpieza por separado:

```ts
world.systems.addEventReceiver(Pixi3DSelectionRequest, (request, ecs) => {
    ecs.query(all(Selected))
        .forEach((selected) => {
            return selected.delete(Selected);
        });
    const entity = ecs.resolve(request.target);

    if (entity) {
        entity.setTag(Selected);
    }
});
world.systems.addEventReceiver(Pixi3DSelectionClearRequest, (_request, ecs) => {
    ecs.query(all(Selected))
        .forEach((selected) => {
            return selected.delete(Selected);
        });
});
```

El componente de vista posee los listeners del root y los elimina al borrar la vista o entidad, durante `World.reset()` y `World.dispose()`. El sistema elimina el listener del fondo al liberar el world. Las vistas clonadas empiezan vacías y el root recreado recibe sus propios listeners y GID. `picking: false` desactiva solicitudes de roots y del fondo.

El picking por slot de `BatchedMesh3D` no está soportado. El engine instalado expone el target pointer a nivel del contenedor batch, pero el payload público y la API batch no identifican un índice de instancia. Sin un adaptador externo de hit-testing, no se puede asociar el hit con una entidad ECS.

## Batch slots

Crea un `Pixi3DBatchSlotPool` por cada `BatchedMesh3D` y asigna leases con `setPixi3DBatchSlot(entity, lease)`. La feature sincroniza roots directos y batch slots. Cada lease se vincula a la identity exacta de la entidad, incluida su generation. Al eliminar la entidad se oculta y libera únicamente su slot actual. La geometry y el material del batch siguen bajo la responsabilidad de su propietario externo.

El sincronizador batch compone translation, rotación Euler completa o quaternion y scale en la matriz de cada slot. Libera el pool y destruye el batch según la política de ownership de la aplicación.

## Ejemplo y snapshots

El ejemplo completo de browser incluye movimiento, selección, visibilidad, eliminación e interpolación. Ejecútalo con `corepack pnpm --filter @forge-ecs/pixi-3d example:browser`. El desarrollo con Vite 8 requiere Node.js 24. Comprueba el bundle de producción con `corepack pnpm --filter @forge-ecs/pixi-3d example:browser:build`.

Los roots Pixi, los listeners de pointer y las factories son datos de ejecución. Guarda un identificador de prefab serializable en un componente de aplicación con stable ID. Antes de guardar, elimina `Pixi3DView` y `Pixi3DVisual`; la limpieza de la vista quita listeners y roots, pero conserva geometry y material compartidos. Después llama a `world.save()`. Tras `world.load(snapshot)`, consulta los identificadores, busca cada factory en el registry de la aplicación y asigna un nuevo `Pixi3DVisual` con `setPixi3DVisual`. El sistema de la feature crea roots nuevos en el siguiente `world.render(0)`. `examples/minimal.ts` ejecuta este rebind explícito para direct roots. No serializa objetos runtime ni ofrece restauración universal automática.

Los batch slot leases también son datos runtime. Después de cargar, asigna leases nuevos por separado desde el `Pixi3DBatchSlotPool` de la aplicación. El paquete no restaura batch slots automáticamente. Los clone hooks dejan vacíos los componentes runtime de view y slot para evitar doble ownership de un objeto o lease.

## Diagnóstico de renderizado

Las funcionalidades exponen contextos de ejecución del mundo mediante `PixiRenderContexts` / `Pixi3DRenderContexts`. Pase `renderer` para la selección en pantalla y `view` para la proyección de cámara 3D. `focusBounds` delega el encuadre explícito al controlador de cámara o viewport de la aplicación. Los contextos son temporales y se desactivan al liberar el mundo. La [integración opcional de Pixi DevTools](https://www.npmjs.com/package/@forge-ecs/devtools-pixi) los descubre sin cambiar el renderizado.

Las concesiones de slots batch ofrecen `setGeometry(geometry, owner?)` y `readSnapshot(owner?)`. La instantánea copia la matriz local y la visibilidad. La geometría solo se conoce si se estableció mediante la concesión. Una concesión obsoleta o un propietario incorrecto no puede leer ni modificar el slot.
