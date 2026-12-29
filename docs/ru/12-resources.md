# Ресурсы и зависимости

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Полное руководство](index.md) · API **0.4.0**

Ресурс принадлежит миру целиком, не entity:

```ts
// doc-check: resources
import { createWorld, resource } from 'forge-ecs';

interface ClockData {
    elapsed: number;
}

const clock = resource<ClockData>();
const ecs = createWorld();

ecs.setResource(clock, { elapsed: 0 });
ecs.initialize();
ecs.getResource(clock).elapsed += 0.5;

if (ecs.tryGetResource(clock)?.elapsed !== 0.5) {
    throw Error('resource');
}

ecs.deleteResource(clock);
ecs.dispose();
```

`setResource(def, value, owned = true)` хранит **переданный instance**, а не shallow clone. Owned-ресурс вызывает onAdd/onDelete; borrowed (`owned=false`) библиотека не освобождает и не сохраняет как owned resource.

`getResource` бросает ошибку при отсутствии, `tryGetResource` возвращает undefined. `deleteResource` возвращает факт удаления. При замене старый ресурс освобождается. Повторный set того же instance с тем же owned не делает лишний teardown.

state.resource — borrowed alias существующего state instance; не подменяйте его вручную. Регистрация `types.resource` — декларативная, фактическое хранение выполняет setResource. Для отправки событий аналогично не нужна предварительная types.event-регистрация.

---

## Владение и операции

Resource descriptor — типизированный ключ. Значение не клонируется: `setResource`
сохраняет переданный instance, так что внешняя ссылка и `getResource` указывают на один
объект. Используйте owned-ресурс, если мир отвечает за его lifecycle. Borrowed-вариант
подходит для значения, которым владеет другое место, и не должен освобождаться миром.

| Метод                | Сигнатура                                        | Контракт                                                              |
| -------------------- | ------------------------------------------------ | --------------------------------------------------------------------- |
| `ecs.setResource`    | `setResource<T>(def, value, owned = true): void` | Устанавливает точный instance и вызывает lifecycle для owned-перехода |
| `ecs.getResource`    | `getResource<T>(def): T`                         | Возвращает значение или бросает при отсутствии                        |
| `ecs.tryGetResource` | `tryGetResource<T>(def): T                       | undefined`                                                            | Возвращает значение или undefined |
| `ecs.deleteResource` | `deleteResource<T>(def): boolean`                | Удаляет ключ и освобождает owned instance                             |

При замене ресурса прежний owned instance проходит `onDelete`, новый — `onAdd`. Повторная
установка того же instance с тем же owned-флагом не выполняет teardown/reacquire.
Смена owned-режима для того же instance меняет ответственность за cleanup. `reset()`
сохраняет ресурсы, `dispose()` освобождает owned-ресурсы и закрывает мир. Поэтому
world-scoped service обычно создают до initialize, устанавливают явно и удаляют при
завершении жизненного цикла приложения.

[← Связи](11-relations-and-graphs.md) · [Оглавление](index.md) · [События →](13-events.md)
