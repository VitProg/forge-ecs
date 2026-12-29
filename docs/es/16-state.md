# Estado

[Guía completa](index.md) · API **0.4.0**

state sirve para datos a nivel de feature, como el perfil del jugador, el inventario, el progreso o la configuración. No necesita una entity ni depende de React.

```ts
// doc-check: state
import { createWorld, state, StateBase } from '@forge-ecs/core';

enum PlayerDirty {
    none = 0,
    health = 1,
    fuel = 2,
    all = health | fuel,
}

class PlayerState extends StateBase<PlayerDirty, { health: number; fuel: number }> {
    constructor() {
        super({ health: 100, fuel: 50 }, PlayerDirty.all);
    }

    setHealth(value: number): void {
        this.setField('health', value, PlayerDirty.health);
    }

    setFuel(value: number): void {
        this.setFieldApprox('fuel', value, PlayerDirty.fuel, 0.001);
    }
}

const playerState = state(PlayerState, { stableId: 'game.player.v1' });
const ecs = createWorld();

ecs.state.register(playerState);

const receiver = ecs.registerEventReceiver(playerState.changedEvent);

ecs.initialize();

const player = ecs.state.get(playerState);

player.setHealth(90);
player.setHealth(80);
player.setFuel(40);
ecs.state.dispatch();

let notifications = 0;

receiver.forEach((event) => {
    notifications++;

    if (event.value.dirty !== PlayerDirty.all) {
        throw Error('Unión de cambios');
    }

    if (event.value.state.read().health !== 80) {
        throw Error('datos de state');
    }
});

if (notifications !== 1 || ecs.getResource(playerState.resource) !== player) {
    throw Error('alias de state');
}

ecs.dispose();
```

El descriptor de state crea automáticamente `changedEvent` y un alias `resource` de la misma instancia. `get`/`tryGet` conservan la clase concreta y todos sus métodos. `register` crea state y devuelve la instancia; registrar de nuevo el mismo descriptor produce un error. CoreState permite registrar por separado antes de `dispatch`, mientras el registry siga abierto, pero en un proyecto conviene registrar state durante el bootstrap.

## Seguimiento de cambios con StateBase

| Método                                           | Comportamiento                                                                           |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `read()`                                         | `Readonly<Data>` superficial, referencia viva                                            |
| `mutable()`                                      | Acceso mutable explícito; después de escribir manualmente hay que llamar a `markChanged` |
| `setField(key, value, sections)`                 | Setter tipado `protected`; compara con `Object.is` y devuelve si hubo cambio             |
| `setFieldApprox(key, value, sections, epsilon?)` | Setter numérico `protected`; valores finitos, epsilon ≥ 0, por defecto 0.0001            |
| `markChanged(sections)`                          | Combina los bits de cambio                                                               |
| `markAllDirty()`                                 | Marca el valor `all` declarado                                                           |
| `hasChanges()`                                   | Indica si hay cambios pendientes                                                         |
| `clearDirty()`                                   | Limpia la máscara; tu batch controla por separado la acumulación detallada               |
| `debugVersion`                                   | Número de marcas de cambio; no es un número de snapshot/frame                            |
| `debugDirtyMask`                                 | Máscara unsigned de 32 bits actual                                                       |
| `dispose()`                                      | Hook sobrescribible para liberar datos propios                                           |

La máscara se limita a 32 bits y al valor `all` que se pasa a `super`. Los bits que queden fuera de `all` se rechazan antes de modificar el campo. Para el bit superior y máscaras combinadas, ten en cuenta la representación unsigned de JavaScript (`>>> 0`); no uses el enum como un conjunto ilimitado de secciones.

`ecs.state.hasChanges`, `markAllDirty` y `dispatch` trabajan sobre todos los nodos registrados. `dispatch` primero separa los batches pendientes de todos los state y después los envía. Los cambios producidos durante el envío quedan para el barrier siguiente. Se prohíbe llamar a `dispatch` de forma recursiva.

## Notificaciones de cambios

`changedEvent` contiene `{ state, dirty }`. `state` es una **referencia viva**, no un snapshot histórico de los campos. Dos receivers pueden leerla después de más cambios y observar datos posteriores. Para registrar un historial o enviar datos por red, emite un evento aparte con un payload inmutable.

Conservar la identidad de la instancia de state no significa conservar la identidad del resultado de `read` después de `load`: se sustituye el objeto Data. No guardes un `const data = state.read()` entre cargas; vuelve a llamar a `read` en la instancia de state conservada.

El CoreState de bajo nivel puede integrarse con un StateHost propio; el host proporciona `sendEvent`/`setResource`/`deleteResource`. `CoreState.save(context)` y `prepareLoad(raw, context)` sirven para integrar un formato: `prepareLoad` comprueba todos los esquemas y devuelve una función de aplicación de un solo uso. En un juego normal, usa World.save/load para restaurar a la vez entities, resources y gid. Si se configura `StateDef.options.onDelete`, sustituye la llamada estándar a `state.dispose` al cerrar; el callback del usuario debe realizar toda la liberación.

## Registro y mutación segura

`state(StateClass, { stableId })` crea un descriptor directamente a partir de una clase de estado sin argumentos. La forma con factory `state(() => new StateClass(), { stableId })` sigue disponible para crear instancias con lógica o valores capturados. Cada descriptor de estado requiere un `stableId` no vacío para asociar los datos al cargar un snapshot. `world.state.register(def)` ejecuta la factory una vez para ese world, conecta state al host del mundo y devuelve la instancia concreta. Volver a registrar el mismo descriptor en el registry produce un error. `world.state.get(def)` exige un nodo existente, mientras que `tryGet(def)` devuelve `undefined` si el descriptor aún no está registrado. Usa `get` cuando el bootstrap garantice su existencia y `tryGet` para una integración opcional.

`read()` devuelve una vista shallow-readonly y el objeto de datos vivo. Protege con TypeScript frente a escrituras en el nivel superior, pero no congela el objeto en runtime ni vuelve inmutable el valor anidado. Modifica campos mediante setters de StateBase o a través de `mutable()`, llamando después obligatoriamente a `markChanged(mask)` si escribes manualmente. Un setter que usa `Object.is` no marca como cambiado el mismo valor; el setter aproximado también comprueba que los números sean finitos y que epsilon sea válido.

La máscara de cambio es un espacio unsigned de 32 bits. `all` se define en el segundo argumento del constructor de `StateBase` y limita las secciones permitidas. `setField` y `setFieldApprox` son métodos `protected` de conveniencia para las subclases. Usa `markChanged(mask)` después de una mutación manual por lotes y `markAllDirty()` cuando se necesite una actualización completa. No uses `clearDirty()` para gestionar la interfaz normalmente: la limpieza pertenece al mecanismo de dispatch y el state detallado debe gestionar por separado su batch detached.

`world.state.dispatch()` ejecuta manualmente un barrier si la aplicación usa su propio bucle de scheduling. En el ciclo normal, `world.update(dt)` y `world.late(dt)` ya lo ejecutan al final de la etapa correspondiente. Antes del dispatch, CoreState separa un batch por cada nodo modificado, así que los cambios que ocurren dentro del callback pasan al barrier siguiente. Se prohíbe un dispatch anidado. Si el envío falla, los batches que no llegaron a enviarse se restauran junto con su máscara de cambios; los eventos enviados correctamente antes del fallo podrían repetirse en el siguiente intento.

El payload de `changedEvent` contiene una referencia a la instancia state y la máscara `dirty`. Comunica que hubo un cambio y sus secciones, pero no conserva un snapshot de Data. Si el handler necesita el valor histórico o un registro para transporte, crea un evento propio con copias solo de los campos necesarios. El alias Resource `state.resource` apunta a la misma instancia. No registres el alias como un segundo recurso owned, porque se duplicaría la responsabilidad de ciclo de vida.

Durante la carga de un snapshot se conserva la identidad de la instancia state y se sustituye Data. Puedes reconstruir una caché derivada en `onRestored()`; las referencias anteriores obtenidas con `read()` quedan apuntando al objeto viejo. Vuelve a leer los datos. `StateDef.options.onDelete` sustituye la llamada estándar a `state.dispose()` cuando se elimina el nodo, así que el callback del usuario debe realizar la limpieza necesaria.

---

[← Features y bootstrap](15-features.md) · [Índice](index.md) · [Cambios detallados de estado →](17-detailed-state.md)
