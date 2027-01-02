# @forge-ecs/contacts

Biblioteca 2D independiente del backend para seguir el ciclo de vida de contactos y calcular geometría de círculos. La entrada principal no depende de ECS, Pixi ni de un motor físico.

## Entradas

- `@forge-ecs/contacts` ofrece `ContactTracker` y comprobaciones círculo/AABB puras.
- `@forge-ecs/contacts/geometry-2d` expone directamente las utilidades geométricas.
- `@forge-ecs/contacts/spatial` genera candidatos swept-circle con `@forge-ecs/spatial`.
- `@forge-ecs/contacts/ecs` ofrece la feature opcional de ForgeECS en fase fixed.

La entrada ECS requiere `@forge-ecs/core` y la entrada spatial requiere `@forge-ecs/spatial`. Contacts no importa Pixi. El ejemplo de navegador usa el adaptador separado `@forge-ecs/pixi`.

## Instalación

```sh
npm install @forge-ecs/contacts@0.1.0
# Solo para los adaptadores opcionales ECS o spatial:
npm install @forge-ecs/core@^0.5.4 @forge-ecs/spatial@^0.2.0
```

## Seguimiento de pares

```ts
import { ContactTracker } from '@forge-ecs/contacts';

const tracker = new ContactTracker({ mode: 'undirected' });
const world = Symbol('simulation');
const a = { world, epoch: 0, id: 2, generation: 0 };
const b = { world, epoch: 0, id: 5, generation: 1 };
tracker.beginFrame(1 / 60);
tracker.submit(a, b, {
    normal: { x: 1, y: 0 },
    point: { x: 4, y: 0 },
    penetration: 0,
});

const result = tracker.endFrame();
if (result.committed) {
    for (const transition of result.events) console.log(transition.type);
}
```

Cada frame completo emite un `enter`, `stay` o `exit` por par. En modo undirected, A/B y B/A se deduplican. La normal apunta del A canónico al B, y el tracker la invierte cuando se intercambia el orden de entrada. En modo `directed`, el orden forma parte de la clave.

Use `abortFrame()` si la recopilación queda incompleta. Los pares del último frame confirmado se conservan y no se generan salidas falsas. Si se supera el límite de eventos, `endFrame()` devuelve `committed: false` sin aplicar transiciones. `snapshot(limit)` devuelve como máximo `limit` copias inmutables. `clear()` elimina el estado derivado sin emitir salidas.

`ContactGid` conserva el símbolo exacto `world`, `epoch`, `id` y `generation`. Es un DTO de identidad, no una referencia a una entidad ECS viva.

## Geometría

`circlesOverlap`, `circleAabbOverlap` y `aabbsOverlap` incluyen el contacto tangencial exacto. `sweepCircleCircle(moving, movingDelta, target, targetDelta)` resuelve movimiento relativo y devuelve `toi` en `[0, 1]`, el punto de contacto y una normal exterior desde target hacia moving. `ContactGeometry.normal` apunta de A a B, por lo que hay que invertir la normal del sweep cuando moving es A.

## Broadphase spatial

`collectSweptCircleCandidates(world, spatial, bodies, options)` reutiliza el `SpatialIndex` existente de centros puntuales. Antes de llamar, sincronice el índice con los centros iniciales de todos los cuerpos. Cada body contiene radio y desplazamiento lineal. `maxTargetRadius` y `maxTargetDisplacement` deben limitar todos los participantes. La consulta cubre ambas trayectorias y devuelve candidatos unordered únicos. Aplique `sweepCircleCircle` para el narrowphase exacto. Los errores de presupuesto del índice o de candidatos se lanzan antes de devolver una lista parcial.

## Feature ECS

El provider lee el estado ECS actual y devuelve un frame narrowphase completo. El archivo ejecutable [`examples/ecs-synthetic.ts`](examples/ecs-synthetic.ts) registra componentes de círculos, consulta sus GID exactos, calcula la geometría del solapamiento y devuelve `{ complete: true, contacts }`. El wiring principal es:

```ts
world.types.component(Position).component(CircleRadius);
world.addFeature(createContactsFeature({ order: 20, collect: collectCircleContacts }));
world.systems.addEventReceiver(ContactsTransition, (transition) => {
    console.log(transition.type, transition.a.id, transition.b.id);
});
```

El callback completo, el narrowphase de círculos y las llamadas fixed-step están en el ejemplo ejecutable. Instale `@forge-ecs/core` para usar el adaptador ECS.

El provider devuelve un frame completo con GID exactos, geometría, `toi` normalizado opcional y exclusions explícitas. En pares duplicados, la última observación aporta conjuntamente la geometría y el TOI. El TOI nunca se deduce de `enter` o `stay` y no existe en `exit`. Un frame incompleto no publica eventos ni cierra pares activos. Los errores se lanzan por defecto. `onError` puede devolver `'abort'` para conservar el frame anterior y registrar diagnósticos acotados.

Registre los receivers antes del primer envío. Los receivers de Core tienen cursores independientes. El tracker del recurso se limpia cuando cambia `entityEpoch` en reset/load y al liberar la feature. Una exclusion de endpoint eliminado conserva su GID y no intenta resolver la entidad borrada.

La feature solo sigue transiciones de contacto. No mueve entidades, no resuelve colisiones y no implementa reglas de daño o gameplay.

## Ejemplos

- `pnpm --filter @forge-ecs/contacts example` ejecuta el ejemplo headless.
- `pnpm --filter @forge-ecs/contacts example:browser` inicia la pequeña escena Pixi 2D.
