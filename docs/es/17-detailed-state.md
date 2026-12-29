# Cambios detallados de estado

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Guía completa](index.md) · API **0.4.0**

Para inventarios y colecciones grandes, una marca de cambio general no es suficiente. Sobrescribe `captureDetailedChanges(): DetailedChangeBatch | undefined`. El batch ofrece:

- `send(host)`: emite eventos de dominio direccionados.
- `clear()`: limpia solo los cambios pendientes ya separados.
- `restore()`: vuelve a combinar los cambios separados si se produce un error.

Si se devuelve un batch, **sustituye** al `changedEvent` general para ese envío. Si se devuelve `undefined`, se emite el `changedEvent` normal. Para invocar `capture`, state debe tener bits dirty.

```ts
// doc-check: detailed-state
import { createWorld, event, state, StateBase } from 'forge-ecs';
import type { DetailedChangeBatch } from 'forge-ecs';

const slotChanged = event<{ index: number }>();

class StorageState extends StateBase<1, { revision: number }> {
    private pending = new Set<number>();

    constructor() {
        super({ revision: 0 }, 1);
    }

    touch(index: number): void {
        this.pending.add(index);
        this.mutable().revision++;
        this.markChanged(1);
    }

    protected override captureDetailedChanges(): DetailedChangeBatch | undefined {
        if (this.pending.size === 0) {
            return undefined;
        }

        const batch = this.pending;

        this.pending = new Set<number>();

        // Las entradas nuevas ya se acumulan en otro conjunto.
        return {
            send: (host) => {
                for (const index of batch) {
                    host.sendEvent(slotChanged, { index });
                }
            },
            clear: () => {
                batch.clear();
            },
            restore: () => {
                for (const index of batch) {
                    this.pending.add(index);
                }

                batch.clear();
            },
        };
    }
}

const storageState = state(() => {
    return new StorageState();
});
const ecs = createWorld();
const storage = ecs.state.register(storageState);
const receiver = ecs.registerEventReceiver(slotChanged);

ecs.initialize();
storage.touch(3);
storage.touch(3);
storage.touch(8);
ecs.state.dispatch();

const seen: number[] = [];

receiver.forEach((event) => {
    seen.push(event.value.index);
});

if (seen.join(',') !== '3,8') {
    throw Error('Batch detallado');
}

ecs.dispose();
```

No hagas que `send`/`clear` se refieran al `this.pending` actual: en ese caso `clear` destruiría los cambios acumulados desde que se separó el batch. Si falla `dispatch`, se restauran las máscaras y los batches incompletos; una parte de los eventos ya enviada podría entregarse otra vez. No se garantiza entrega exactly-once.

Después de `load`, `onRestored()` permite reconstruir cachés derivadas y generar un batch detallado de actualización completa. Se limpian los cambios detallados pendientes anteriores, pero se conserva la instancia de state. Si sustituyes el `changedEvent` general por un flujo detallado, planifica una notificación completa de la interfaz tras restaurar, no solo eventos de slots modificados.

## Ciclo de vida del batch separado

`captureDetailedChanges()` solo se llama cuando la máscara dirty no está vacía. La implementación debe separar sincrónicamente los cambios direccionados del contenedor donde se acumularán los siguientes cambios. Después de separarlo, CoreState conserva el batch hasta que terminen el envío y el commit. `send(host)` puede emitir cualquier cantidad de eventos tipados mediante StateHost, pero si lanza un error, los receivers podrían ver algunos mensajes que ya se enviaron.

`clear()` solo se llama después de enviar correctamente y debe destruir los datos de ese batch separado. `restore()` se usa cuando falla dispatch para volver a combinar los datos separados con el estado aún vigente. Ambos pueden formar parte de un rollback que ya contiene cambios nuevos, por lo que no se debe limpiar ni sustituir el conjunto actual completo. Si varios cambios al mismo índice dentro de un batch deben agruparse, implementa deduplicación por clave.

El batch detallado devuelto reemplaza por completo al evento `changedEvent` normal para ese dispatch. Si `captureDetailedChanges()` devuelve `undefined`, CoreState emite la máscara dirty estándar. Así se puede elegir entre una invalidación general y un flujo direccionado, pero el consumidor debe conocer el protocolo elegido. Para una interfaz que necesite volver a leer todo el estado, añade un evento de actualización completa o una sección dirty y admite explícitamente el refresh tras `load`.

Al restaurar un snapshot, se eliminan los cambios detached anteriores y después se llama a `onRestored()`. Si el hook marca state dirty y crea un batch de actualización completa, se enviará en el siguiente barrier de dispatch. No envíes el refresh de interfaz antes de reconstruir todas las cachés derivadas del juego.

---

[← Estado](16-state.md) · [Índice](index.md) · [Guardar y cargar →](18-snapshots.md)
