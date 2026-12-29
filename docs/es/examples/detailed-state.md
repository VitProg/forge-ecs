# Cambios detallados de colecciones

[← Volver a ejemplos](../examples.md)

## Objetivo

Implementa la captura detallada con `StateBase` y `DetailedChangeBatch`, y después envía un evento tipado para un lote separado de cambios de colección.

## Cómo funciona

1. Hereda de `StateBase` para recopilar índices modificados y actualizar la revisión.
2. Registra el estado y un receptor de evento tipado.
3. Marca índices, captura un batch separado, envía sus entradas y vuelve a capturar para comprobar que ya se consumieron.

## Resultado esperado

Las comprobaciones verifican las entradas capturadas y que una captura posterior no repite cambios ya consumidos.

## Ejecutar este ejemplo

`pnpm build`

`node dist/examples/detailed-state.js`

## Código fuente

[https://github.com/VitProg/forge-ecs/blob/main/examples/detailed-state.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/detailed-state.ts)

<details>
<summary>Código completo</summary>

A continuación aparece el código completo.

```typescript
import { createWorld, event, state, StateBase } from '../src/index.js';
import type { DetailedChangeBatch } from '../src/index.js';

const SlotChanged = event<{ index: number }>();

class StoreState extends StateBase<1, { revision: number }> {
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

        const captured = this.pending;

        this.pending = new Set<number>();

        return {
            send: (host) => {
                for (const index of captured) {
                    host.sendEvent(SlotChanged, { index });
                }
            },
            clear: () => {
                captured.clear();
            },
            restore: () => {
                for (const index of captured) {
                    this.pending.add(index);
                }

                captured.clear();
            },
        };
    }
}
const Store = state(() => {
    return new StoreState();
});
const ecs = createWorld();
const store = ecs.state.register(Store);
const changes = ecs.registerEventReceiver(SlotChanged);

ecs.initialize();
store.touch(2);
store.touch(7);
ecs.update(1 / 60);
const indexes: number[] = [];

changes.forEach(({ value }) => {
    return indexes.push(value.index);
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
console.log('detailed-state: detached collection changes and typed event dispatch');
```

</details>
