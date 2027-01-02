# @forge-ecs/rapier2d

`@forge-ecs/rapier2d` es una feature opcional de física fixed-step para ForgeECS basada en el paquete WASM fijado `@dimforge/rapier2d-compat` 0.21.0. ForgeECS es dueño de los datos ECS y del bucle de la aplicación. Rapier es dueño del movimiento de cuerpos rígidos. Este paquete no depende de PixiJS ni de lógica de juego.

## Instalación e inicialización

```sh
npm install @forge-ecs/rapier2d@0.1.0 @forge-ecs/core@^0.5.4 @forge-ecs/movement@0.1.0
# Solo al usar el adaptador opcional manifold-to-Contacts:
npm install @forge-ecs/contacts@0.1.0
```

Inicializa de forma asíncrona el WASM integrado antes de inicializar el mundo Core. Cada llamada crea una definición de feature. Cada mundo que la registra posee un recurso Rapier `World`.

```ts
import { createWorld } from '@forge-ecs/core';
import { createRapier2dFeature } from '@forge-ecs/rapier2d';

const world = createWorld();
world.addFeature(await createRapier2dFeature({ gravity: { x: 0, y: -9.81 }, order: 20 }));
world.initialize();
// Crea entidades y avanza con world.fixed(dtSeconds).
world.dispose(); // libera el Rapier World que pertenece al mundo
```

`gravity` vale `(0, -9.81)` por defecto y `order` vale `0`. La feature rechaza gravity/order no finitos y pasos fixed no positivos o no finitos.

## Componentes y formas de collider

La entrada pública exporta `PhysicsBody`, `PhysicsCollider`, `AngularVelocity`, `createPhysicsBodyConfig`, `DEFAULT_PHYSICS_BODY_CONFIG`, `createRapier2dFeature`, `getRapierBody`, `getRapierColliders`, `getRapierColliderOwner`, `castRapierCircle` y `overlapRapierCircle` con sus tipos de opciones y resultados.

Una entidad con `PhysicsBody` también necesita `Position`, `Rotation` y `Velocity` de `@forge-ecs/movement`. `PreviousPosition` y `PreviousRotation` se actualizan cuando están presentes. `AngularVelocity` es opcional y almacena radianes por segundo. Los modos de cuerpo son `dynamic`, `fixed`, `kinematicPosition` y `kinematicVelocity`. `createPhysicsBodyConfig()` usa por defecto un cuerpo dynamic con gravity scale `1`, damping lineal y angular cero, sleep activado y CCD desactivado. Los campos override son `type`, `gravityScale`, `linearDamping`, `angularDamping`, `canSleep` y `ccdEnabled`.

Una entidad tiene un rigid body y cero o más registros multi `PhysicsCollider`. Las formas locales disponibles son `ball`, `cuboid` y `convexHull`. Cada registro puede configurar translation/rotation local, density, friction, restitution, sensor y enabled. El collider predeterminado es una bola de radio `0.5` en el origen, rotation `0`, density `1`, friction `0.5`, restitution `0`, sensor desactivado y enabled activado. Un convex hull necesita al menos tres puntos locales finitos. Varias piezas convexas permanecen unidas al mismo body. Así, un adaptador geométrico puede describir una forma compuesta sin que este paquete se apropie de operaciones de polígonos.

Los cuerpos dynamic escriben pose y velocity en los componentes de movimiento después de cada paso. Los cuerpos fixed y position-kinematic leen pose desde ECS. Los velocity-kinematic leen velocity desde ECS. `order` determina la posición del sistema fixed de física entre otros sistemas fixed de Core.

## Lifecycle y handles

La feature crea handles de body/collider cuando aparece la configuración de los componentes, actualiza los colliders si cambian sus descripciones y elimina handles cuando desaparece el componente body o la entidad. Los snapshots de Core conservan la configuración ECS serializable. Los handles de Rapier son estado runtime derivado y se reconstruyen en el siguiente fixed step después de cargar Core. Al disponer el mundo Core, se limpian los mapas runtime y se libera una sola vez su Rapier `World`.

`getRapierBody(world, gid)` devuelve un body vivo o `undefined`. `getRapierColliders(world, gid)` devuelve los handles de collider de la entidad. `getRapierColliderOwner(world, handle)` resuelve un handle activo al GID ECS. Los handles pertenecen a un world y dejan de ser válidos tras eliminar la entidad, cargar/reconstruir el mundo o disponerlo. No los conserves más allá de esos límites de lifecycle.

`castRapierCircle(world, options)` realiza una consulta de primer impacto contra el estado más reciente del query pipeline de Rapier. `origin` y `rotation` definen la pose inicial world del círculo, `delta` es el desplazamiento de un tick normalizado, `radius` debe ser positivo y `maxToi` debe estar en `(0, 1]`. El predicado opcional `acceptGid` filtra propietarios ECS completos, incluidas entidades con varios collider records. El resultado contiene el GID exacto del propietario, el handle del collider alcanzado, el TOI normalizado, el punto witness world del collider objetivo y la normal world exterior desde el objetivo hacia el círculo. Programa la consulta después del fixed step de Rapier cuyo estado de colliders quieres leer. Si el círculo es el endpoint A de ContactTracker, invierte esa normal para usar la convención A-a-B del tracker.

`overlapRapierCircle(world, options)` realiza una consulta stationary de intersección y devuelve GID propietarios únicos e inmutables. No proporciona punto, normal ni TOI. Úsala para gating de overlap o selección. El tracker Contacts requiere geometría real de contacto, por lo que estos resultados no se pueden enviar como observaciones `ContactsTransition`.

## Adaptador del ciclo de contactos

El subpath opcional `@forge-ecs/rapier2d/contacts` conecta los manifolds de Rapier con el tracker backend-neutral `@forge-ecs/contacts/ecs`. Añade primero la feature Rapier y registra después Contacts con un orden de fixed system mayor:

```ts
import { createRapier2dFeature } from '@forge-ecs/rapier2d';
import { createRapierContactsFeature } from '@forge-ecs/rapier2d/contacts';
import { ContactsTransition } from '@forge-ecs/contacts/ecs';

world.addFeature(await createRapier2dFeature({ order: 10 }));
world.addFeature(createRapierContactsFeature({ order: 11 }));
world.systems.addEventReceiver(ContactsTransition, (transition) => {
    console.log(transition.type, transition.a, transition.b);
});
```

El adaptador lee manifolds de contacto sólido de Rapier después del fixed step, deduplica los colliders compuestos en un solo par unordered de entidades ECS y transfiere el punto y la normal world reales del manifold. El TOI no está disponible porque los manifolds de pares de Rapier no informan del tiempo de un sweep. Las intersecciones sensor no cuentan como contactos para este adaptador porque carecen de una normal de manifold. La eliminación de un endpoint produce un exit explícito `destroyed`; quitar el body/collider produce `removed`. La separación produce el exit normal del tracker. Core reset/load cambia el epoch de entidad y limpia en silencio la generación anterior del tracker, sin exit sintético de reset.

Si gameplay también recopila synthetic sweeps, crea una sola instancia de `createRapierContactsCollector()` y combina sus `contacts` y `exclusions` completas dentro del mismo provider Contacts. No registres una segunda Contacts feature en ese World. El collector solo conserva pares observados por Rapier, así que no clasificará pares sintéticos ajenos como `removed`.

## Ejemplo headless y comprobaciones

Desde un checkout de ForgeECS, ejecuta `pnpm --filter @forge-ecs/rapier2d example`. `dist/examples/headless-lifecycle.js`, incluido en el paquete, crea un body con dos convex colliders, avanza pasos fixed, comprueba la sincronización de pose, destruye la entidad y dispone el mundo. El script `test` compila TypeScript y ejecuta pruebas de lifecycle. `prepack` compila la salida del paquete.

## Alcance y licencias

La feature raíz ofrece lifecycle de body/collider y sincronización de transforms. El subpath opcional `@forge-ecs/rapier2d/contacts` recopila transiciones de manifolds reales de Rapier mediante `@forge-ecs/contacts`. El paquete no descompone polígonos, no construye meshes, no aplica damage ni elige reglas de gameplay. El código fuente del paquete usa licencia MIT. La dependencia Rapier fijada usa Apache-2.0. La atribución y el texto íntegro de la licencia están incluidos en [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) y `LICENSES/Apache-2.0.txt`.
