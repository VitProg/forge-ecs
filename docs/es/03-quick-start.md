# Primer ejemplo funcional

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Guía completa](index.md) · API **0.4.0**

En este ejemplo creamos un mundo con entidades que tienen posición y velocidad, y las actualizamos mediante un sistema.

```ts
// doc-check: quick-start
import { all, component, createWorld, none, tag } from 'forge-ecs';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Velocity = component(() => {
    return { x: 0, y: 0 };
});
const Dead = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity)
    .tag(Dead);
ecs.systems.addUpdate((dt, world) => {
    world.query(all(Position, Velocity), none(Dead))
        .forEachStableComponents((p, v) => {
            p.x += v.x * dt;
            p.y += v.y * dt;
        });
});
ecs.initialize();

const ship = ecs
    .newEntity()
    .set(Position, { x: 10, y: 20 })
    .set(Velocity, { x: 6, y: 0 });

ecs.update(0.5);

if (ship.read(Position).x !== 13) {
    throw Error('Comprobación del movimiento');
}

ecs.dispose();
```

Primero declaramos los tipos, los registramos y añadimos los sistemas. Después llamamos a `initialize`. A continuación, el host crea entidades y ejecuta las etapas. Los componentes pueden usarse antes de `initialize`, pero las consultas y las etapas por frame requieren un mundo inicializado. Normalmente conviene seguir este orden de bootstrap.

## Qué hace cada paso

1. `component` describe una factory para el registro inicial e infiere su tipo de TypeScript. Los valores todavía no pertenecen a una entidad concreta.
2. `ecs.types` conecta los descriptors con el almacenamiento de ese mundo. Un descriptor puede registrarse en mundos independientes, pero los registros no se comparten.
3. `addUpdate` guarda el callback del sistema. Se invocará durante `ecs.update`, no al registrarlo.
4. `initialize` ejecuta el bootstrap de features y el ciclo de vida de los sistemas. Después quedan disponibles las consultas y las etapas por frame.
5. `set` crea o sustituye los datos de una entidad concreta. La consulta selecciona las entidades que tienen ambos componentes obligatorios y no tienen `dead`.
6. `forEachStableComponents` proporciona los registros ya preparados. El ejemplo modifica sus campos, pero no crea ni elimina entidades dentro del callback.
7. `dispose` finaliza el ciclo de vida de los sistemas y libera los datos que pertenecen al mundo.

Con una velocidad de 6, `dt = 0.5` desplaza la coordenada en 3. ForgeECS no impone una unidad de tiempo; las aplicaciones suelen pasar segundos y mantener esa unidad de forma coherente en todos los sistemas.

## Ampliar el ejemplo

Para acceder a `entity.gid` y a los componentes a la vez, sustituye el recorrido por `forEachStableEntityComponents`. Para crear o eliminar entidades como resultado de una detección, primero emite un evento y luego procésalo en otro sistema. Para usar `for...of` directamente, consulta la sección de [iteradores de query](08-queries.md#iteradores).

---

[← Instalación e inicio](02-installation.md) · [Índice](index.md) · [Descriptors y tipos →](04-descriptors-and-types.md)
