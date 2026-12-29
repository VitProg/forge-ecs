# Módulos de lógica e inicio del mundo

[Guía completa](index.md) · API **0.5.0**

Una feature agrupa los types, state, services y systems de una parte de la aplicación, como movimiento, combate o interfaz. Úsala cuando quieras registrar esas piezas juntas al iniciar el mundo. Una feature es un módulo de lógica, no una escena ni un renderer. Durante el bootstrap se registran las fases de todas las features antes de inicializar los sistemas.

```ts
// doc-check: features
import { all, component, createFeature, createWorld } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});
const MovementFeature = createFeature({
    registerTypes(ecs) {
        ecs.types.component(Position);
    },
    registerSystems(ecs) {
        ecs.systems.addUpdate((dt, current) => {
            current.query(all(Position))
                .forEachStableComponents((position) => {
                    position.x += dt;
                });
        });
    },
});
const ecs = createWorld()
    .addFeature(MovementFeature);

ecs.initialize();

const entity = ecs.newEntity()
    .ensure(Position);

ecs.update(1);

if (entity.read(Position).x !== 1) {
    throw new Error('Feature bootstrap failed');
}

ecs.dispose();
```

`ecs.addFeature(feature)` y `ecs.features.add(feature)` registran un descriptor creado con `createFeature`. Sus hooks son opcionales:

1. `registerTypes`: components/tags/Multi/relations.
2. `registerState`: descriptores de estado tipados.
3. `registerServices`: recursos y adaptadores.
4. `registerSystems`: etapas y receivers.

El bootstrap recorre **todas las features en cada etapa**: primero types de todas, luego state de todas, services de todas y systems de todas, y después `init` de los sistemas. Un service puede obtener state de otra feature sin depender del orden de sus `registerServices`, siempre que ese state se haya registrado en su etapa. Las dependencias complejas entre servicios todavía requieren un orden explícito o separar responsabilidades.

Un descriptor de feature se identifica por su identidad de objeto. No se puede registrar el mismo descriptor dos veces en un World, pero se puede reutilizar en otro World. Mantén los datos runtime mutables de cada mundo en state, recursos o contextos de sistema. No se implementan cambios dinámicos ni la eliminación de features después de initialize.

Los descriptores de feature describen el setup y no poseen estado de ciclo de vida por mundo. Los hooks de limpieza pertenecen a sistemas, state y recursos owned. Si falla el bootstrap, el mundo intenta limpiarse mediante `dispose`.

## Fases de bootstrap y contratos de extensión

Cada hook definido recibe el mismo `World`. El registry llama a `registerTypes` en todas las features, luego a `registerState`, después a `registerServices` y por último a `registerSystems`. A continuación, `SystemRegistry.initialize()` crea los contextos de sistema y ejecuta sus hooks `init`. Son cuatro fases globales, no cuatro callbacks seguidos por feature.

Este orden define límites prácticos:

- `registerTypes` declara descriptors component, tag, Multi y relation. Debe completar el esquema antes de `world.initialize()` y no crear entities.
- `registerState` registra descriptors e instancias de state en el registro de estado del mundo. En la fase de services ya estarán disponibles los state registrados por todas las features.
- `registerServices` construye adaptadores de servicio y los guarda mediante `world.setResource`. En esta fase pueden existir los servicios de features anteriores, pero el orden todavía depende de la lista de features. Evita dependencias cíclicas ocultas entre servicios.
- `registerSystems` solo añade sistemas al registry. Cuando llegue su `init`, ya habrán terminado todas las fases de services.

Registra los contratos compartidos en una feature común o en la feature que los posee, y conecta consumidores mediante descriptores event o servicios tipados. Por ejemplo, una feature de movimiento puede emitir `DamageRequested`, mientras que una feature de salud se suscribe y actualiza su state. El emisor solo conoce el payload del evento, no la clase concreta de salud. Si el consumidor necesita un resultado síncrono, usa un service con un método explícito.

Un descriptor de feature se puede instalar en varios mundos. Dentro de un World, el mismo descriptor solo se puede añadir una vez. No hay un ID string configurable ni una caché de instancias de feature. Se prohíbe añadir features después de que comience initialize.

Si falla una fase o el `init` de un sistema, `World.initialize()` inicia `World.dispose()` y vuelve a lanzar el error original. La limpieza incluye el ciclo de vida de sistemas, state y recursos owned. El registro parcial de servicios no tiene un hook de rollback en la feature. Para recursos con efectos secundarios, usa `onDelete` del descriptor y ownership del mundo, o haz que el registro tolere un bootstrap parcial.

## Servicio, evento y state en dos features

```ts
// doc-check: arch-feature-service-event-state
import { createFeature, createWorld, event, resource, state } from '@forge-ecs/core';

const addPoints = event<{ amount: number }>();
const pointsService = resource<{
    request(amount: number): void;
}>();
const pointsState = state({
    stableId: 'game.points',
    createData() {
        return { total: 0 };
    },
    actions(context) {
        return {
            add(amount: number) {
                context.set('total', context.read().total + amount);
            },
        };
    },
});
const PointsFeature = createFeature({
    registerState(ecs) {
        ecs.state.register(pointsState);
    },
    registerSystems(ecs) {
        ecs.systems.addEventReceiver(addPoints, (payload, current) => {
            current.state.get(pointsState)
                .actions.add(payload.amount);
        });
    },
});
const PointsServiceFeature = createFeature({
    registerServices(ecs) {
        ecs.setResource(pointsService, {
            request(amount) {
                ecs.sendEvent(addPoints, { amount });
            },
        });
    },
});
const ecs = createWorld()
    .addFeature(PointsServiceFeature)
    .addFeature(PointsFeature);

ecs.initialize();

const display = ecs.registerEventReceiver(pointsState.changedEvent);

ecs.getResource(pointsService)
    .request(4);
ecs.update(0);

let shownTotal = -1;

display.forEach((record) => {
    shownTotal = record.value.state.read().total;
});

if (shownTotal !== 4) {
    throw new Error('Feature passes must register state before services');
}

display.dispose();
ecs.dispose();
```

En este ejemplo, la feature de service se añade deliberadamente antes que la feature de state. Todos los registros de state se ejecutan antes de la fase de services, por lo que el service puede enviar una solicitud tras el bootstrap. El comando viaja por event, el state cambia en el sistema receiver y el barrier de update del mundo publica su changed event para el receiver de display. Las features no acceden directamente a las clases de las demás.

---

[← Sistemas y orden de ejecución](14-systems.md) · [Índice](index.md) · [Estado →](16-state.md)
