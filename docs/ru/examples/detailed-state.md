# Подробные изменения коллекции

[← К примерам](../examples.md)

## Назначение

Показывает типизированные events для отделённого batch изменений коллекции с помощью отдельного per-world runtime buffer из `createContext()`.

## Как работает пример

1. Revision store входит в snapshot data, а pending slot indexes находятся в отдельном runtime context.
2. `captureDetailedChanges` заменяет pending set перед созданием операций `send`, `clear` и `restore`.
3. Dispatch отправляет event для каждого захваченного индекса и очищает только этот отделённый set.

## Ожидаемый результат

Receiver получает индексы 2 и 7, revision равен 2, у state barrier не остаётся ожидающих изменений.

## Запуск примера

`pnpm dlx @forge-ecs/examples detailed-state`

## Исходник

[examples/detailed-state.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/detailed-state.ts)

::: details Полный код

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
