# Sistemas y orden de ejecución

[Guía completa](index.md) · API **0.4.0**

Los sistemas aplican reglas de la aplicación a los datos de las entidades. Úsalos para separar el comportamiento del almacenamiento y controlar el orden, la recepción de eventos, la preparación y la limpieza. El host invoca las etapas `update`, `fixed`, `late` y `render` cuando corresponde. El mundo no inicia un bucle automático. `init` y `destroy` son callbacks de ciclo de vida, no etapas de cada frame.

```ts
// doc-check: system-factories
import {
    all,
    component,
    createWorld,
    createSystem,
    createCallOnceSystem,
    createEventSystem,
    event,
} from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});
const damage = event<{ amount: number }>();
const ecs = createWorld();

ecs.types.component(Position);

let disposed = false;
let received = 0;
const movement = createSystem({
    init(world) {
        /* world: World; setup después de registrar los servicios. */
    },
    update(dt, world) {
        // dt: number, world: World
        world.query(all(Position))
            .forEachStableComponents((p) => {
                p.x += dt;
            });
    },
    destroy(world) {
        disposed = true;
    },
});
const once = createCallOnceSystem((world) => {
    world.newEntity()
        .ensure(Position);
});
const onDamage = createEventSystem(damage, {
    handle(payload, world) {
        received += payload.amount;
    }, // payload: { amount: number }
});

ecs.systems.addUpdate(movement, 100);
ecs.systems.addCallOnce(once);
ecs.systems.addEventReceiver(damage, onDamage, 200);
ecs.initialize();
ecs.sendEvent(damage, { amount: 5 });
ecs.update(0.5);

if (
    ecs.query(all(Position))
        .one()
        ?.read(Position).x !== 0.5 ||
    received !== 5
) {
    throw Error('Sistemas');
}

ecs.dispose();

if (!disposed) {
    throw Error('Destrucción');
}
```

`createSystem` también acepta una función con parámetros `dt` y `world`. `createCallOnceSystem` acepta una función `(world) => void` o `{ init, destroy? }`. `createEventSystem(damage, handler)` acepta una función `(payload, world) => void` o `{ handle, init?, destroy? }`; el tipo de payload se obtiene del descriptor. Todos los argumentos del ciclo de vida se infieren sin anotaciones manuales. Las factories devuelven la misma referencia, sin wrapper de runtime ni registro; el sistema todavía debe pasarse a `addUpdate`, `addCallOnce` o `addEventReceiver`. El descriptor de event en la factory da el tipo, no crea una suscripción.

`init`/`destroy` son opcionales y `update` es obligatorio. Una factory de objeto conserva los métodos concretos declarados: `movement.init` y `movement.destroy` no tienen tipo opcional. Se rechazan al declarar el sistema la ausencia de `update`, argumentos incorrectos y nombres desconocidos como `destory`. Los campos de estado adicionales no forman parte del contrato de las factories; guarda el estado en un closure o usa una clase `implements System`. En una clase, TypeScript requiere anotar los parámetros de los métodos, ya que `implements` no los infiere desde la interfaz.

También se aceptan directamente funciones y objetos normales. Como alternativa a la factory, puedes usar un objeto `satisfies System`: también tipa los parámetros según el contexto y comprueba el contrato.

El valor `order` debe ser finito; en caso de empate se conserva el orden de registro. Registra todos los sistemas antes de `initialize`.

| Registro                                   | Llamada del host            | Dispatch automático de state             |
| ------------------------------------------ | --------------------------- | ---------------------------------------- |
| `addUpdate(system, order?)`                | `ecs.update(dt)`            | Tras completar la etapa correctamente    |
| `addFixed(system, order?)`                 | `ecs.fixed(dt)`             | No                                       |
| `addLate(system, order?)`                  | `ecs.late(dt)`              | Tras completar la etapa correctamente    |
| `addRender(system, order?)`                | `ecs.render(dt)`            | No                                       |
| `addCallOnce(system, order?)`              | `init` durante `initialize` | No hay una etapa por frame independiente |
| `addRateLimitedUpdate(hz, system, order?)` | Dentro de `update`          | Barrier compartida de update             |
| `addEventReceiver(def, handler, order?)`   | Lee el receiver en update   | Barrier compartida de update             |

`dt` es un número finito no negativo. El host elige la unidad de tiempo; normalmente se usan segundos. ECS no ejecuta automáticamente un fixed-step ni conoce un `Time` global. Llamar directamente a `ecs.systems.update(dt)` no activa el state barrier; normalmente se usa la fachada World.

Los sistemas se inicializan en el orden combinado de `order` y registro, y se liberan en orden inverso. Si `init` falla, se cierran los sistemas cuya inicialización ya empezó, incluido el que falló. No se puede invocar de nuevo la misma etapa desde su callback; si hay una excepción se libera el running guard. Un error en `update` interrumpe el resto de la etapa y omite el dispatch automático que debía seguirla.

## Trabajo de una sola ejecución

```ts
ecs.systems.addCallOnce((world) => {
    /* Crear la escena inicial. */
});
ecs.systems.addCallOnce({
    init: (world) => {
        /* Crear un recurso. */
    },
    destroy: (world) => {
        /* Liberar el ownership propio. */
    },
});
```

## Limitar la frecuencia

`addRateLimitedUpdate(10, system)` acumula `dt` hasta 0.1 segundos y pasa todo el tiempo acumulado en **una sola** llamada, tras la cual reinicia el accumulator. Un `dt` grande no genera varios pasos catch-up. `dt=0` no llama al sistema interno; `hz≤0` significa cada `dt` positivo. `hz` debe ser finito.

## Receiver de sistema

```ts
ecs.systems.addEventReceiver(
    damage,
    (payload, world) => {
        // payload tiene el tipo del evento y no incluye .value.
    },
    200,
);
```

También puedes pasar `{ handle, init?, destroy? }`. El receiver se crea antes del `init` interno y se cierra incluso si falla `init`/`destroy`. El orden de los sistemas determina si el handler ve los eventos enviados antes durante ese `update`.

Un `changedEvent` de state emitido por el barrier automático **al final** de `update` queda disponible para el sistema receiver en su ejecución siguiente. Para actualizar la UI en el mismo frame, puedes leer un receiver independiente después de `ecs.update` o usar `late` con el orden adecuado.

## Orden de ejecución y límites de las etapas

`addUpdate`, `addFixed`, `addLate`, `addRender`, `addCallOnce`, `addRateLimitedUpdate` y `addEventReceiver` devuelven el mismo `SystemRegistry` para encadenar registros. Añade todos antes de `ecs.initialize()`. El registry los ordena por `order` finito y, en caso de empate, por orden de incorporación. Las llamadas dentro de una misma etapa mantienen un orden estable.

`ecs.update(dt)` ejecuta los sistemas update y después un `state.dispatch()` si el recorrido termina correctamente. `ecs.late(dt)` aplica un barrier equivalente tras los sistemas late. `fixed` y `render` solo ejecutan su grupo. Llamar directamente a `ecs.systems.update(dt)` omite el barrier de World; por eso el host suele llamar a la fachada del mundo. ECS no determina la frecuencia de fixed/render, el reloj ni la política catch-up.

El `init(world)` de todos los sistemas se ejecuta durante el bootstrap, después de registrar los types, state y services de todas las features. En `dispose`, se llama a `destroy(world)` en orden inverso para todos los sistemas cuya inicialización empezó, incluso si su `init` falló. Los errores de `destroy` se agrupan en `AggregateError`. Un error en `update` detiene el grupo actual, libera el guard de la etapa y no ejecuta el state barrier posterior.

Una etapa no puede invocarse a sí misma de nuevo desde su callback. Tampoco se pueden ejecutar desde callbacks otras operaciones que exijan un safe point del mundo. Comunica la intención entre etapas mediante event o state, en vez de llamar a `ecs.load`, `ecs.reset` o `ecs.dispose` desde un sistema.

`addRateLimitedUpdate(hz, system)` guarda el accumulator en la envoltura de ese registro. Al alcanzar el intervalo, pasa el `dt` acumulado en una llamada y pone el accumulator a cero. Por eso, un paso grande no se divide en varias llamadas. `hz` debe ser finito. Si `hz <= 0`, se llama al sistema interno en cada `dt` positivo.

`addEventReceiver(def, handler, order)` registra el receiver en `init` y lo cierra en `destroy`, incluso si ocurre un error. Un evento enviado por un sistema puede procesarlo el receiver en el mismo grupo `update` si el receiver se ejecuta después del emisor y el evento ya existía al comenzar su `forEach`. Un registro enviado desde el propio callback receiver queda fuera del límite del recorrido actual.

## Elegir la forma del sistema

Una función resulta cómoda para un update sin estado. La forma de objeto sirve cuando se necesita estado relacionado y liberación explícita. Guarda el estado mutable en los campos de la instancia del sistema o en un closure cerrado, y registra una instancia independiente para cada mundo. `createSystem`, `createCallOnceSystem` y `createEventSystem` comprueban el contrato al declararse y devuelven la referencia original; no añaden el sistema al mundo.

En un sistema de eventos, `handle` recibe el payload directamente, sin `EventRecord`; `init` puede preparar el handler y `destroy` debe liberar los recursos de su propiedad. La factory `createEventSystem(def, system)` usa el descriptor para inferir en compilación el tipo de payload, pero la suscripción solo aparece después de `addEventReceiver`. No sustituyas un descriptor event estable por otro descriptor con el mismo tipo de payload: los canales runtime se indexan por el token del descriptor.

Mantén el trabajo del callback al mínimo y no cuentes con que se vuelva a entregar un registro después de una excepción. El receiver adelanta el cursor antes de llamar al handler, así que repetir la etapa no reproducirá el evento ya iniciado. Para procesamiento repetible, conserva el trabajo en state/resource duradero o modela explícitamente el retry.

---

[← Eventos](13-events.md) · [Índice](index.md) · [Features y bootstrap →](15-features.md)
