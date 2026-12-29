# Cambios detallados de state

[Guía completa](index.md) · API **0.5.0**

Usa un detailed change batch cuando una colección necesite notificaciones direccionables en lugar de un único dirty event general. Guarda claves e índices pendientes en `createContext()` para que los buffers runtime queden fuera de los datos del snapshot.

El contrato del batch incluye:

- `send(host)` envía eventos de dominio tipados para los cambios separados.
- `clear()` borra solo el batch detached después de una entrega correcta.
- `restore()` vuelve a combinar los cambios detached si dispatch falla.

Si el hook devuelve un batch, sustituye al `changedEvent` general de ese dispatch. Devuelve `undefined` para enviar la dirty mask normal. Capture se ejecuta solo si hay dirty bits.

```ts
// doc-check: detailed-state
import { createWorld, event, state } from '@forge-ecs/core';
import type { DetailedChangeBatch } from '@forge-ecs/core';

const slotChanged = event<{ index: number }>();

const Store = state({
    stableId: 'game.storage.v1',
    sections: {
        Revision: 1,
    } as const,
    createData() {
        return {
            revision: 0,
        };
    },
    createContext() {
        return {
            pending: new Set<number>(),
        };
    },
    actions(context) {
        return {
            touch(index: number) {
                context.runtime.pending.add(index);
                context.set('revision', context.read().revision + 1, ['Revision']);
            },
        };
    },
    captureDetailedChanges(context): DetailedChangeBatch | undefined {
        if (context.runtime.pending.size === 0) {
            return undefined;
        }

        const captured = context.runtime.pending;

        context.runtime.pending = new Set<number>();

        return {
            send(host) {
                for (const index of captured) {
                    host.sendEvent(slotChanged, { index });
                }
            },
            clear() {
                captured.clear();
            },
            restore() {
                for (const index of captured) {
                    context.runtime.pending.add(index);
                }
            },
        };
    },
    onRestored(context) {
        context.runtime.pending.clear();
    },
});

const ecs = createWorld();
const store = ecs.state.register(Store);
const receiver = ecs.registerEventReceiver(slotChanged);

ecs.initialize();
store.actions.touch(3);
store.actions.touch(8);
ecs.state.dispatch();

const seen: number[] = [];

receiver.forEach((entry) => {
    seen.push(entry.value.index);
});

if (seen.join(',') !== '3,8' || store.read().revision !== 2) {
    throw new Error('Detailed batch');
}

ecs.dispose();
```

No cierres `send`, `clear` o `restore` sobre una propiedad que se sustituye al separar un batch. El ejemplo captura una Set y dirige las escrituras nuevas a otra. Si falla el envío, se restauran las máscaras y batches pendientes. Algunos eventos ya pueden haber llegado a receivers, por lo que un reintento puede duplicar entregas.

Después de cargar un snapshot, el handle y el contexto runtime conservan su identidad. El objeto Data se sustituye y `onRestored` puede reconstruir el estado derivado y limpiar detalles pendientes obsoletos. Si las notificaciones detalladas sustituyen el evento general, prepara una actualización completa explícita tras la carga.

## Ciclo de vida del batch detached

`captureDetailedChanges()` se ejecuta cuando los dirty bits ya se han separado del frame actual. La implementación debe separar sincrónicamente los cambios direccionables de las escrituras que aparezcan durante la entrega. `CoreState` conserva cada batch hasta terminar send y commit.

`clear()` solo se llama después de enviar correctamente y debe limpiar únicamente el batch capturado. `restore()` se usa tras un error y debe combinar los cambios capturados con el buffer runtime actual sin perder las escrituras posteriores a la separación. Añade deduplicación por clave si varias escrituras a una dirección deben agruparse.

El batch reemplaza por completo al `changedEvent` normal en ese dispatch. Mantén un protocolo consistente para los consumers o añade otro evento de actualización completa. Los buffers runtime no se serializan.

---

[← State](16-state.md) · [Contents](index.md) · [Snapshots and loading →](18-snapshots.md)
