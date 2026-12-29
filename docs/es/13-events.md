# Eventos

[Guía completa](index.md) · API **0.5.0**

Los eventos comunican sucesos a sus consumidores, como daño, una acción terminada o una notificación para la interfaz. Úsalos cuando varios receptores independientes deban reaccionar sin acoplar el emisor a cada uno. Para valores que siguen vigentes, usa state.

```ts
// doc-check: events
import { createWorld, event } from '@forge-ecs/core';

const damage = event<{ amount: number }>();
const ecs = createWorld();

ecs.initialize();

const gameplay = ecs.registerEventReceiver(damage);
const ui = ecs.registerEventReceiver(damage);

ecs.sendEvent(damage, { amount: 10 });

let total = 0;

gameplay.forEach((event) => {
    total += event.value.amount;
});
ui.forEach((event) => {
    total += event.value.amount;
});

if (total !== 20) {
    throw Error('Receptores independientes');
}

gameplay.dispose();
ecs.deleteEventReceiver(ui);
ecs.dispose();
```

Cada receiver tiene un cursor independiente; leer con uno no consume los eventos para el otro. Un receiver nuevo solo ve los eventos enviados después de registrarse. Si no hay receivers, los mensajes no se acumulan. Los registros antiguos se liberan cuando los han leído todos los receivers interesados; un consumidor lento u olvidado retiene la cola.

El wrapper `EventRecord<T>` tiene una propiedad `value` readonly, pero el payload no queda congelado en profundidad. Sin `clone`, se presta: cambiar el objeto original después de `send` también cambia su contenido. Con `clone`, se hace una sola copia al enviar, no una copia por receiver. No modifiques el payload compartido desde el handler.

## Límites de lectura y errores

`forEach` fija un límite superior. Un evento enviado desde el handler no entra en el recorrido ya iniciado por ese receiver; otro receiver que empiece después puede leerlo en su propio recorrido. No es una barrera global de «solo para el frame siguiente».

El registro actual se considera consumido antes de ejecutar el callback. Si el handler lanza una excepción, ese receiver no vuelve a recibirlo; los registros que aún no se leyeron permanecen en la cola. Está prohibido leer de forma recursiva el mismo receiver. Si se cierra desde su callback, el recorrido termina.

`ecs.events.clear()` limpia las colas, conserva las suscripciones y reinicia los cursores; se cancela el batch antiguo que siga activo. `dispose` invalida los receivers. El EventBus proporciona diagnóstico mediante `bufferedEventCount`, `receiverCount`, `isReading` e `isDisposed`; el receiver expone `isDisposed`.

Se exporta `new EventBus()` para uso independiente; sus métodos `registerEventReceiver`/`sendEvent`/`deleteEventReceiver`/`clear`/`dispose` son equivalentes a la fachada del mundo. No pases un receiver a un EventBus distinto.

## Contrato de la API y usos habituales

- `event<T>(options?)` crea el descriptor de un canal. El descriptor es la clave de identidad de runtime, así que el emisor y el receptor deben importar el mismo objeto descriptor, no crear cada uno su propio `event<T>()`.
- `ecs.registerEventReceiver(def)` devuelve un `EventReceiver<T>` independiente. `forEach(callback)` le pasa un `EventRecord<T>` con `value`, y `dispose()` libera solo ese cursor. `ecs.deleteEventReceiver(receiver)` también verifica que pertenezca a este bus.
- `ecs.sendEvent(def, value)` agrega un registro solo si hay al menos un receiver. Los eventos no son un historial para futuras suscripciones ni invocan el handler de forma síncrona.
- `ecs.events.clear()` cancela la cola acumulada y mantiene activos los receivers. `ecs.dispose()` cierra el bus e invalida todos los receivers.

Un evento sirve para un comando o una notificación puntual entre subsistemas cuyos receptores pueden aparecer por separado. Si el valor debe persistir cuando no haya subscriptores, guárdalo en component, resource o state. Si el emisor necesita conocer el resultado, event no ofrece un canal de respuesta; usa una llamada normal al servicio.

No compartas un payload mutable entre varios propietarios ni lo cambies después de `sendEvent`. El descriptor puede declarar `clone`, pero se hace una sola copia por envío y la comparten todos los receivers. Si el callback lanza, el receiver ya ha consumido el registro; un handler con efectos secundarios debe estar preparado para una ejecución parcial.

Al leer, el receiver captura la revision vigente y el final de la cola. Los registros nuevos no entran en el recorrido actual, y `clear()` cambia la revision y lo interrumpe. Un receiver no puede leerse a sí mismo de forma anidada. Los receivers distintos son independientes, así que su sincronización depende de dónde se llamen, no de un frame global.

## Dos consumidores independientes del mismo descriptor

```ts
// doc-check: arch-independent-event-receivers
import { createWorld, event } from '@forge-ecs/core';

const notice = event<{ text: string }>();
const ecs = createWorld();

ecs.initialize();

const auditReceiver = ecs.registerEventReceiver(notice);
const screenReceiver = ecs.registerEventReceiver(notice);
const audit: string[] = [];
let screenText = '';

ecs.sendEvent(notice, { text: 'ready' });

auditReceiver.forEach((record) => {
    audit.push(record.value.text);
});

screenReceiver.forEach((record) => {
    screenText = record.value.text;
});

if (audit.join(',') !== 'ready' || screenText !== 'ready') {
    throw Error('Cada receiver debe tener su propio cursor');
}

auditReceiver.dispose();
screenReceiver.dispose();
ecs.dispose();
```

Ambos recorridos reciben el registro aunque el primero ya lo haya leído. Una suscripción diferida comienza en el final actual del canal y solo ve los envíos posteriores. Libera explícitamente el receiver cuando termina su propietario; si no, su cursor conserva el prefijo pendiente de lectura.

---

[← Recursos y servicios](12-resources.md) · [Índice](index.md) · [Sistemas y orden de ejecución →](14-systems.md)
