# Подробные изменения состояния

[Полное руководство](index.md) · API **0.5.0**

Для коллекций, которым нужны адресные уведомления вместо одного общего dirty event, используйте detailed change batch. Храните pending keys и индексы в `createContext()`, чтобы runtime buffers не попадали в snapshot data.

Контракт batch содержит:

- `send(host)` отправляет типизированные domain events для отделённых изменений.
- `clear()` очищает только detached batch после успешной доставки.
- `restore()` объединяет detached changes обратно при ошибке dispatch.

Если hook вернул batch, он заменяет обычный `changedEvent` для этого dispatch. Возврат `undefined` оставляет отправку обычной dirty mask. Capture запускается только при наличии dirty bits.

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

Не захватывайте в `send`, `clear` или `restore` свойство, которое заменяется при отделении batch. Пример сохраняет одну Set и направляет новые записи в другую. При ошибке отправки mask и незавершённые batches возвращаются. Часть событий могла уже попасть к receivers, поэтому повторная отправка может дать дубликаты.

После snapshot load handle и runtime context остаются теми же. Объект Data заменяется, после чего `onRestored` может восстановить derived state и очистить устаревшие pending details. Если detailed notifications заменяют общий event, предусмотрите отдельное полное обновление consumers после load.

## Жизненный цикл detached batch

`captureDetailedChanges()` вызывается после отделения dirty bits текущего кадра. Реализация должна синхронно отделить текущие адресные изменения от записей, которые могут появиться во время доставки. `CoreState` хранит каждый batch до завершения send и commit.

`clear()` вызывается только после успешной отправки и должен очищать только захваченный batch. `restore()` выполняется после ошибки и должен объединить захваченные изменения с живым runtime buffer, не удалив изменения после отделения. Если повторные записи одного адреса должны объединяться, добавьте дедупликацию по ключу.

Batch полностью заменяет обычный `changedEvent` в этом dispatch. Сохраняйте один протокол для consumers или добавьте отдельный full-refresh event. Runtime buffers не сериализуются.

---

[← State](16-state.md) · [Contents](index.md) · [Snapshots and loading →](18-snapshots.md)
