# Адресные изменения state

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Полное руководство](index.md) · API **0.4.0**

Для хранилищ и больших коллекций общего dirty недостаточно. Переопределите protected `captureDetailedChanges(): DetailedChangeBatch | undefined`. Batch предоставляет:

- `send(host)` — отправляет адресные domain events.
- `clear()` — очищает только отделённые pending-изменения.
- `restore()` — сливает отделённые изменения обратно при ошибке.

Если batch возвращён, он **заменяет** общий changedEvent для этой отправки. Если undefined — отправляется обычный changedEvent. Чтобы capture был вызван, state должен иметь dirty-биты.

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

        // Новые записи уже идут в отдельный набор.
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
    throw Error('Detailed batch');
}

ecs.dispose();
```

Не замыкайте send/clear на текущий `this.pending`: clear иначе уничтожит изменения, накопленные после отделения. При ошибке dispatch маски и незавершённые batches возвращаются; уже отправленная часть событий может быть доставлена повторно. Exactly-once delivery не гарантируется.

После load `onRestored()` позволяет перестроить derived caches и сформировать full-refresh detailed batch. Старые pending detailed изменения очищаются; instance state сохраняется. Если вы заменили общий changedEvent detailed-потоком, обязательно продумайте полное уведомление UI после restore, а не только отдельные изменённые слоты.

## Жизненный цикл detached batch

`captureDetailedChanges()` вызывается только при ненулевой dirty mask. Реализация должна синхронно отделить накопленные адресные изменения от контейнера, в который последующие setters добавят новые изменения. После detach CoreState хранит batch до завершения send и commit. `send(host)` может отправлять любое количество typed event-ов через StateHost, но исключение означает, что часть уже отправленных сообщений может быть видима receiver-ам.

`clear()` вызывается только после успешного send и должна уничтожить данные именно этого detached batch. `restore()` используется при ошибке dispatch для слияния detached данных обратно в ещё актуальное состояние. Оба действия могут быть частью rollback с уже появившимися новыми изменениями, поэтому нельзя очищать или заменять общий текущий набор. Предусмотрите дедупликацию по ключу, если несколько изменений одного адреса в одном batch должны схлопнуться.

Возвращённый detailed batch полностью заменяет обычное событие `changedEvent` для данного dispatch. Если вызов `captureDetailedChanges()` возвращает `undefined`, CoreState отправит стандартную dirty-маску. Это позволяет выбрать между общим invalidation и адресным потоком, однако потребитель должен знать выбранный протокол. Для UI, которому нужно перечитать всё состояние, добавьте отдельное полное событие или dirty-секцию и явно поддержите refresh после load.

При восстановлении snapshot прежние detached pending changes очищаются, затем вызывается `onRestored()`. Если hook помечает state dirty и создаёт full-refresh batch, он будет отправлен следующим dispatch barrier. Не отправляйте UI refresh до восстановления всех игровых derived caches.

---

[← Состояние](16-state.md) · [Оглавление](index.md) · [Сохранение и загрузка →](18-snapshots.md)
