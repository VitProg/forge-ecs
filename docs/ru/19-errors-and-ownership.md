# Ошибки, владение и освобождение

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Полное руководство](index.md) · API **0.4.0**

Основная модель синхронная: исключения поднимаются вызывающему host. Query/stage guards снимаются в finally. Изменённые игровые значения не откатываются автоматически.

При cleanup ошибка одного ресурса не должна лишать остальные попытки освобождения: библиотека собирает ошибки в AggregateError. Не вызывайте рекурсивно destroy/reset/load/dispose мира из hooks очистки. В onDelete достаточно освободить принадлежащий записи handle.

Порядок World.dispose: системы → feature registry → state → reset entities/events → остальные ресурсы → EventBus → освобождение stores/caches. Для закрытия взаимозависимых адаптеров учитывайте этот порядок. Повторный dispose не освобождает ресурсы повторно.

Factory/clone/codec не должны заранее приобретать native ownership. Если onAdd частично создал ресурс и упал, onDelete вызывается для rollback. Делайте cleanup идемпотентным относительно частично созданных полей, но не рассчитывайте на повторный вызов после уже выполненного удаления.

## Граница ответственности

| Ситуация                                       | Поведение ForgeECS                                           | Ответственность приложения                                   |
| ---------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------ |
| Callback query бросил исключение               | Проход прекращается, guard снимается                         | Решить, продолжать ли кадр; изменения значений уже выполнены |
| `onAdd` упал после частичного создания ресурса | Предпринимается cleanup неудавшейся записи                   | `onDelete` должен понимать частично заполненное состояние    |
| Один cleanup бросил исключение                 | Остальные cleanup получают свою попытку, ошибки агрегируются | Записать причину, не повторять слепо весь teardown           |
| Во время system callback нужен save/load       | Вызов отклоняется как небезопасный                           | Отложить операцию до внешней точки между стадиями            |
| State dispatch не завершён                     | Незавершённые изменения возвращаются по batch-контракту      | Пользовательский detailed batch должен поддерживать restore  |

## Cleanup продолжается после ошибки

```ts
// doc-check: core-cleanup-errors
import { createWorld, resource } from 'forge-ecs';

const closed: string[] = [];
const first = resource<{ label: string }>({
    onDelete(value) {
        closed.push(value.label);

        throw new Error('Ошибка первого ресурса');
    },
});
const second = resource<{ label: string }>({
    onDelete(value) {
        closed.push(value.label);
    },
});
const ecs = createWorld();

ecs.setResource(first, { label: 'first' });
ecs.setResource(second, { label: 'second' });
ecs.initialize();

let failed = false;

try {
    ecs.dispose();
} catch (error) {
    if (!(error instanceof AggregateError)) {
        throw error;
    }

    failed = true;
}

if (!failed || closed.join(',') !== 'first,second') {
    throw new Error('Cleanup остальных ресурсов должен продолжиться');
}

ecs.dispose();

if (closed.length !== 2) {
    throw new Error('Повторного освобождения быть не должно');
}
```

Пример намеренно имитирует сбой освобождения. Повторный `dispose` безопасен, но не является повторной попыткой неудавшегося внешнего действия. Если адаптеру требуется retry сетевого закрытия или записи на диск, это отдельная политика host.

## Safe point

Держите `save`, `load`, `reset` и `dispose` снаружи query, lifecycle hooks, чтения receivers и запуска систем. Удобный host сначала завершает `ecs.update`, обрабатывает запрос сохранения и лишь затем начинает следующую стадию. Для передачи самого намерения используйте событие или флаг приложения, а не вложенный `load` внутри обработчика столкновения.

---

[← Сохранение и загрузка](18-snapshots.md) · [Оглавление](index.md) · [Хранилища и память →](20-storage-and-performance.md)
