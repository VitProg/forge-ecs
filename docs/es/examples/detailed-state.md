# Cambios detallados de una colección

[← Volver a los ejemplos](../examples.md)

## Propósito

Muestra eventos tipados para un batch de colección separado, usando un buffer runtime independiente por world mediante `createContext()`.

## Funcionamiento

1. La revisión del store forma parte del snapshot; los índices de slots pendientes viven en el contexto runtime aparte.
2. `captureDetailedChanges` sustituye el conjunto pendiente antes de crear operaciones `send`, `clear` y `restore`.
3. Dispatch envía un evento por índice capturado y limpia solo ese conjunto separado.

## Resultado esperado

El receiver obtiene los índices 2 y 7, la revisión queda en 2 y no quedan cambios pendientes en la barrera.

## Ejecutar el ejemplo

`pnpm dlx @forge-ecs/examples detailed-state`

## Fuente

[examples/detailed-state.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/detailed-state.ts)

::: details Código completo

```typescript
import { createWorld, event, state } from '@forge-ecs/core';
import type { DetailedChangeBatch } from '@forge-ecs/core';

const SlotChanged = event<{ index: number }>();

const Store = state({
    stableId: 'example.detailed-store',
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
                    host.sendEvent(SlotChanged, { index });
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
        context.runtime.pending.add(-1);
    },
});

const ecs = createWorld();
const store = ecs.state.register(Store);
const changes = ecs.registerEventReceiver(SlotChanged);

ecs.initialize();
store.actions.touch(2);
store.actions.touch(7);
ecs.update(1 / 60);
const indexes: number[] = [];

changes.forEach(({ value }) => {
    indexes.push(value.index);
});

if (
    indexes.join(',') !== '2,7' ||
    store.read().revision !== 2 ||
    ecs.state.hasChanges()
) {
    throw new Error('Detailed state batch did not dispatch and clear correctly');
}

changes.dispose();
ecs.dispose();
console.log('detailed-state: per-world runtime buffer and typed event dispatch');
```

:::
