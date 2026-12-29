# Módulos de lógica e inicio del mundo

[Guía completa](index.md) · API **0.4.0**

Una feature agrupa los types, state, services y systems de una parte de la aplicación, como movimiento, combate o interfaz. Úsala cuando quieras registrar esas piezas juntas al iniciar el mundo. Una feature es un módulo de lógica, no una escena ni un renderer. Durante el bootstrap se registran las fases de todas las features antes de inicializar los sistemas.

```ts
// doc-check: features
import { all, component, createWorld, FeatureBase } from '@forge-ecs/core';
import type { World } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});

class MovementFeature extends FeatureBase {
    override registerTypes(world: World): void {
        world.types.component(Position);
    }

    override registerSystems(world: World): void {
        world.systems.addUpdate((dt, current) => {
            current.query(all(Position))
                .forEachStableComponents((p) => {
                    p.x += dt;
                });
        });
    }
}

const ecs = createWorld()
    .addFeature(new MovementFeature());

ecs.initialize();

const e = ecs.newEntity()
    .ensure(Position);

ecs.update(1);

if (e.read(Position).x !== 1) {
    throw Error('Feature');
}

ecs.dispose();
```

`ecs.addFeature(feature)` y `ecs.features.add(feature)` registran una feature. `FeatureBase` proporciona cuatro métodos sobrescribibles:

1. `registerTypes`: components/tags/Multi/relations.
2. `registerState`: nodos de CoreState.
3. `registerServices`: recursos y adaptadores.
4. `registerSystems`: etapas y receivers.

El bootstrap recorre **todas las features en cada etapa**: primero types de todas, luego state de todas, services de todas y systems de todas, y después `init` de los sistemas. Un service puede obtener state de otra feature sin depender del orden de sus `registerServices`, siempre que ese state se haya registrado en su etapa. Las dependencias complejas entre servicios todavía requieren un orden explícito o separar responsabilidades.

Por defecto, el `id` es el constructor de la clase. Dos instancias de una clase se consideran duplicadas. Para añadir instancias deliberadamente, define `override readonly id: object = {};` y garantiza que los datos registrados sean independientes. No se implementan cambios dinámicos de features ni su eliminación después de `initialize`.

Los hooks de liberación del ciclo de vida pertenecen a los sistemas, state y recursos; `FeatureBase` no tiene su propio `destroy`. Si falla el bootstrap, se intenta limpiar el mundo mediante `dispose`.

## Fases de bootstrap y contratos de extensión

Cada método de `FeatureBase` recibe el mismo `World`. El registry llama primero a `registerTypes` en todas las features; después, a `registerState` en todas; luego, a `registerServices` en todas; y por último, a `registerSystems` en todas. A continuación se invoca `SystemRegistry.initialize()`, que ejecuta los `init` de los sistemas. Son cuatro fases separadas, no cuatro callbacks seguidos para cada feature.

Este orden define límites prácticos:

- `registerTypes` declara descriptors component, tag, Multi y relation. Debe completar el esquema antes de `world.initialize()` y no crear entities.
- `registerState` registra descriptors e instancias de state en CoreState. En la fase de services ya estarán disponibles los state registrados por todas las features.
- `registerServices` construye adaptadores de servicio y los guarda mediante `world.setResource`. En esta fase pueden existir los servicios de features anteriores, pero el orden todavía depende de la lista de features. Evita dependencias cíclicas ocultas entre servicios.
- `registerSystems` solo añade sistemas al registry. Cuando llegue su `init`, ya habrán terminado todas las fases de services.

Registra los contratos compartidos en una feature común o en la feature que los posee, y conecta consumidores mediante descriptores event o servicios tipados. Por ejemplo, una feature de movimiento puede emitir `DamageRequested`, mientras que una feature de salud se suscribe y actualiza su state. El emisor solo conoce el payload del evento, no la clase concreta de salud. Si el consumidor necesita un resultado síncrono, usa un service con un método explícito.

Una feature funciona dentro de un mundo y no es un contenedor con ciclo de vida independiente. `FeatureRegistry.add` solo admite una feature para cada `id`; por defecto es el constructor de la clase. Añadir otra instancia de la misma clase requiere sobrescribir deliberadamente el ID de objeto y usar descriptors/servicios propios; de otro modo puede haber conflictos entre tokens runtime o recursos. Después de iniciar `initialize`, se prohíbe añadir features dinámicamente.

Si falla una fase o el `init` de un sistema, `World.initialize()` inicia `World.dispose()` y vuelve a lanzar el error original. La limpieza incluye el ciclo de vida de sistemas, state y recursos owned. No cuentes con que un `registerServices` incompleto se revierta automáticamente mediante un método de feature: `FeatureBase` no tiene hook `destroy`. Para recursos con efectos secundarios, usa `onDelete` del descriptor y ownership del mundo, o haz que el registro sea seguro frente a una ejecución parcial.

## Servicio, evento y state en dos features

```ts
// doc-check: arch-feature-service-event-state
import {
    createWorld,
    event,
    FeatureBase,
    resource,
    state,
    StateBase,
} from '@forge-ecs/core';
import type { World } from '@forge-ecs/core';

const addPoints = event<{ amount: number }>();
const pointsService = resource<{
    request(amount: number): void;
}>();

class PointsState extends StateBase<1, { total: number }> {
    constructor() {
        super({ total: 0 }, 1);
    }

    add(amount: number): void {
        this.setField('total', this.read().total + amount, 1);
    }
}

const pointsState = state(PointsState, { stableId: 'game.points' });

class PointsFeature extends FeatureBase {
    override registerState(world: World): void {
        world.state.register(pointsState);
    }

    override registerSystems(world: World): void {
        world.systems.addEventReceiver(addPoints, (payload, current) => {
            current.state.get(pointsState)
                .add(payload.amount);
        });
    }
}

class PointsServiceFeature extends FeatureBase {
    override registerServices(world: World): void {
        world.setResource(pointsService, {
            request(amount) {
                world.sendEvent(addPoints, { amount });
            },
        });
    }
}

const ecs = createWorld()
    .addFeature(new PointsServiceFeature())
    .addFeature(new PointsFeature());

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
    throw Error(
        'Las fases de feature deben hacer que state esté disponible para services',
    );
}

display.dispose();
ecs.dispose();
```

En este ejemplo, la feature de service se añade deliberadamente antes que la feature de state. Todos los registros de state se ejecutan antes de la fase de services, por lo que el service puede enviar una solicitud tras el bootstrap. El comando viaja por event, el state cambia en el sistema receiver y el barrier de update del mundo publica su changed event para el receiver de display. Las features no acceden directamente a las clases de las demás.

---

[← Sistemas y orden de ejecución](14-systems.md) · [Índice](index.md) · [Estado →](16-state.md)
