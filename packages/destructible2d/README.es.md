# @forge-ecs/destructible2d

Capa neutral respecto al backend para el estado de destrucción 2D. Agrupa cutters locales por identidad exacta de entidad y revisión base, ejecuta una unión y una diferencia por objetivo pendiente, prepara datos inmutables de fragmentos y actualiza las revisiones registradas solo tras la confirmación de una aplicación atómica del host.

El paquete no posee un World de ForgeECS, cuerpos Rapier, renderer, puntuación, reglas de daño ni ciclo de juego. `DestructionGid` es un DTO de identidad de transporte estructuralmente compatible con Core `EntityGID`. El host lo adapta a su identidad ECS y aplica sus datos de física y render antes de llamar a `acknowledgeApply`.

## Instalación

```sh
npm install @forge-ecs/destructible2d@0.1.0 @forge-geometry2d/core@0.1.0
```

## API pública y ciclo de vida

```ts
const controller = new DestructionController(geometryBackend, {
    maxPendingApplyEvents: 32,
});
controller.registerTarget(sourceGid, polygon);
controller.queueCut({ sourceGid, baseRevision: 0, cutter });
const event = controller.processTick(1, 1).events[0];
if (event) controller.acknowledgeApply(event, exactNewFragmentGids);
```

`DestructionController` recibe un `GeometryBackend` inyectado. `queueCut` valida identidad exacta, objetivo, revisión base, límite de cola y ausencia de un commit pendiente. `processTick(tick, maxTargets)` aplica una cuota síncrona de objetivos pendientes. Agrupa los cutters del objetivo y ejecuta una diferencia. `maxPendingApplyEvents` (256 por defecto) limita los commits preparados sin confirmación del host. Cuando se alcanza el límite, los objetivos restantes siguen en cola y aparecen en `deferredTargets`. El commit preparado permanece pendiente hasta que el host termine la aplicación y confirme con `acknowledgeApply`.

Cada evento incluye geometría de polígonos conectados, triangulación real, piezas convexas, revisiones y centros de masa locales. La política de masa/velocidad física y la creación de entidades pertenecen al host. Tras un fallo de aplicación, el host puede eliminar y volver a registrar el objetivo con su geometría anterior para limpiar el intento pendiente.

Un carve conserva el GID de origen e incrementa la revisión. Un split exige GID nuevos de fragmento dentro del mismo world y epoch. Destroy requiere una lista vacía. Los snapshots confirmados sirven para cortes posteriores sobre los nuevos fragmentos.

`npm run example` ejecuta un ejemplo headless de cola, commit preparado y confirmación del host. Se está preparando el primer lanzamiento `0.1.0`; aún no se ha publicado.

El ejemplo ejecutable está en [`examples/headless.mjs`](examples/headless.mjs). Crea target/cutter, procesa un split y confirma GID nuevos de fragmento. En un host real, usa las identities exactas de las entidades ECS creadas y confirma solo después de aplicar con éxito los datos de física/render.
