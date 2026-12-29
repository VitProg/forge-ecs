# State

[Guía completa](index.md) · API **0.5.0**

State guarda datos de nivel de feature, como perfil, inventario, progreso y ajustes. Se define con un descriptor de objeto, sin una clase de estado ni herencia.

```ts
// doc-check: state
import { createWorld, state } from '@forge-ecs/core';

const Player = state({
    stableId: 'game.player.v1',
    sections: {
        Health: 1,
        Fuel: 2,
    } as const,
    createData() {
        return {
            health: 100,
            fuel: 50,
        };
    },
    actions(context) {
        return {
            damage(amount: number) {
                context.patch({ health: Math.max(0, context.read().health - amount) }, [
                    'Health',
                ]);
            },
            refuel(amount: number) {
                context.set('fuel', context.read().fuel + amount, ['Fuel']);
            },
        };
    },
});

const ecs = createWorld();
const player = ecs.state.register(Player);
const receiver = ecs.registerEventReceiver(Player.changedEvent);

ecs.initialize();
player.actions.damage(10);
player.actions.damage(10);
player.setApprox('fuel', 40, 0.001, ['Fuel']);
ecs.state.dispatch();

let notifications = 0;

receiver.forEach((entry) => {
    notifications++;

    if (entry.value.dirty !== 3 || entry.value.state.read().health !== 80) {
        throw new Error('State data or dirty mask');
    }
});

if (notifications !== 1 || ecs.getResource(Player.resource) !== player) {
    throw new Error('State alias or event barrier');
}

ecs.dispose();
```

El descriptor expone un `changedEvent` tipado y un alias de `resource` no propietario. `register` devuelve un handle con tipos de `actions` y datos inferidos a partir de la definición. Cada world crea sus propios datos, contexto runtime y objeto de acciones. Registrar el mismo descriptor dos veces en una world produce un error.

## Datos y seguimiento de cambios

| Método del handle                            | Comportamiento                                                    |
| -------------------------------------------- | ----------------------------------------------------------------- |
| `read()`                                     | Vista `Readonly<Data>` superficial del objeto de datos actual     |
| `patch(partial)`                             | Aplica campos superiores modificados y marca todas las secciones  |
| `patch(partial, sections)`                   | Marca solamente los nombres de sección tipados elegidos           |
| `set(key, value, sections?)`                 | Relaciona el tipo de valor con el campo y compara con `Object.is` |
| `setApprox(key, value, epsilon?, sections?)` | Setter numérico finito; epsilon predeterminado `0.0001`           |
| `mutable()`                                  | Acceso mutable explícito; llama `markChanged` después de escribir |
| `markChanged(...sections)`                   | Combina los dirty bits nombrados                                  |
| `markAllDirty()`                             | Marca todas las secciones declaradas                              |
| `hasChanges()`                               | Indica si quedan cambios pendientes                               |
| `clearDirty()`                               | Limpia los bits; los buffers detallados usan sus propios hooks    |

`sections` es un objeto con máscaras únicas de un bit dentro de 32 bits. TypeScript comprueba los nombres. Si se omite, se usa una sección implícita `all`. `patch` sin lista marca todas las secciones cuando cambia al menos un campo. `set` y el setter aproximado no marcan un no-op. `mutable()` no observa escrituras; no hay Proxy ni diff profundo.

`debugVersion` cuenta marcas de cambio, no frames. `debugDirtyMask` expone la máscara unsigned actual de 32 bits. `hasChanges`, `markAllDirty` y `dispatch` a nivel de world recorren los estados registrados. Dispatch separa todos los batches antes de enviarlos. Los cambios durante la entrega quedan pendientes para el siguiente barrier. El dispatch recursivo no está permitido.

## Actions y contexto runtime

`actions(context)` se ejecuta una vez por cada registro del descriptor en cada world. Los métodos devueltos se usan mediante `handle.actions`. El contexto lee los datos actuales con `read()`, así que las acciones siguen válidas después de que una carga de snapshot sustituya el objeto Data. `createContext()` es opcional y sirve para caches, colecciones y buffers detallados. Cada world obtiene su propio valor runtime, que no se guarda en snapshots.

`captureDetailedChanges`, `onRestored` y `dispose` reciben el mismo contexto tipado y el mismo valor runtime. `onRestored` puede reconstruir caches tras una carga. `dispose` se ejecuta una vez al liberar el registro de estados. Callbacks y handles runtime no se serializan.

Un `StateHandle` conservado sigue siendo utilizable después de `World.dispose()`. Sus métodos operan sobre datos desvinculados, mientras que las operaciones del registro quedan cerradas y ya no pueden obtener ni registrar estados.

## Eventos, snapshots y cambios seguros

El payload de `changedEvent` contiene `{ state, dirty }`. `state` es una referencia live al handle, no una copia histórica. Dos receivers pueden leer de ella un valor más reciente. Crea otro payload de evento para datos históricos o transporte.

`read()` devuelve una vista readonly superficial. TypeScript impide escribir campos superiores a través de ella, pero no congela el objeto en runtime. No conserves `const data = handle.read()` al cargar. El handle registrado y el alias resource mantienen su identidad, mientras que el objeto `Data` se sustituye. Vuelve a llamar a `read()` después de la carga.

El codec predeterminado admite registros planos de campos primitivos. Los campos complejos requieren un `codec` explícito con `write` y `read` validados. `world.save/load` restaura state junto con entities, resources y referencias de entity. `CoreState.save` y `prepareLoad` son herramientas de integración de formato. `prepareLoad` valida todos los schemas antes de devolver una función de aplicación de un solo uso.

Registra los estados durante el bootstrap antes de `world.initialize()`. Las acciones pueden modificar sus datos mediante el contexto tipado. Evita conservar referencias mutables directas durante trabajo asíncrono. Si usas `mutable()`, marca la sección correspondiente para que actúe el barrier normal.

---

[← Features and bootstrap](15-features.md) · [Contents](index.md) · [Detailed state changes →](17-detailed-state.md)
