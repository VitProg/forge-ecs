# Состояние

[Полное руководство](index.md) · API **0.5.0**

State предназначен для данных уровня игровой функции: профиля игрока, инвентаря, прогресса и настроек. Состояние задаётся object descriptor, без класса состояния и наследования.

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

Descriptor создаёт типизированный `changedEvent` и невладеющий alias в `resource`. `register` возвращает handle, типы `actions` и данных которого выводятся из definition. Каждая world создаёт собственные Data, runtime context и actions. Повторная регистрация того же descriptor в одной world завершается ошибкой.

## Data и отслеживание изменений

| Метод handle                                 | Поведение                                                         |
| -------------------------------------------- | ----------------------------------------------------------------- |
| `read()`                                     | Shallow `Readonly<Data>` текущего объекта данных                  |
| `patch(partial)`                             | Применяет изменившиеся поля верхнего уровня и отмечает все секции |
| `patch(partial, sections)`                   | Отмечает только выбранные типизированные имена секций             |
| `set(key, value, sections?)`                 | Связывает тип значения с полем и использует `Object.is`           |
| `setApprox(key, value, epsilon?, sections?)` | Numeric setter с finite-проверкой; epsilon по умолчанию `0.0001`  |
| `mutable()`                                  | Явный mutable доступ; после записи вызовите `markChanged`         |
| `markChanged(...sections)`                   | Объединяет dirty bits названных секций                            |
| `markAllDirty()`                             | Отмечает все объявленные секции                                   |
| `hasChanges()`                               | Проверяет наличие ожидающих dirty данных                          |
| `clearDirty()`                               | Очищает pending bits; detailed buffers управляются hooks batch    |

`sections` — объект с уникальными one-bit mask в пределах 32 бит. TypeScript проверяет имена. Если `sections` не задан, используется одна неявная секция `all`. `patch` без списка секций отмечает все секции, если хотя бы одно поле изменилось. `set` и approximate setter не ставят dirty при no-op. `mutable()` не наблюдает изменения, Proxy и deep diff не используются.

`debugVersion` считает вызовы отметки, а не кадры. `debugDirtyMask` возвращает текущую unsigned 32-bit mask. World-level `hasChanges`, `markAllDirty` и `dispatch` работают по зарегистрированным state. Перед отправкой dispatch отделяет все pending batches. Изменения, сделанные во время доставки event, остаются до следующего barrier. Рекурсивный dispatch запрещён.

## Actions и runtime context

`actions(context)` вызывается один раз для каждой регистрации descriptor в каждой world. Возвращённые методы доступны как `handle.actions`. Контекст читает текущие данные через `read()`, поэтому actions остаются работоспособными после snapshot load, заменяющего объект Data. Необязательный `createContext()` предназначен для caches, коллекций и detailed-change buffers. Runtime value отдельный для каждой world и не попадает в snapshot.

`captureDetailedChanges`, `onRestored` и `dispose` получают тот же типизированный context и тот же runtime value. `onRestored` может восстановить derived caches после load. `dispose` вызывается один раз при освобождении state registry. Callback-и и runtime handles не сериализуются.

Сохранённый ранее `StateHandle` остаётся работоспособным после `World.dispose()`. Его методы изменяют отсоединённые данные, а операции registry закрыты и больше не могут получать или регистрировать states.

## Events, snapshots и безопасные изменения

Payload `changedEvent` имеет форму `{ state, dirty }`. `state` — live handle, а не исторический snapshot. Разные receivers могут прочитать из него более позднее значение. Для исторических данных или передачи по сети создавайте отдельный event payload.

`read()` возвращает shallow readonly view. TypeScript запрещает запись верхнего уровня через это представление, но объект не замораживается во время выполнения. Не сохраняйте `const data = handle.read()` через load. Handle и resource alias сохраняют identity, а объект `Data` заменяется. После load снова вызовите `read()`.

Default codec принимает плоские записи с primitive fields. Для сложных полей задайте `codec` с проверяющими `write` и `read`. `world.save/load` восстанавливает state вместе с entities, resources и entity references. Низкоуровневые `CoreState.save` и `prepareLoad` оставлены для интеграции форматов. `prepareLoad` проверяет все state schemas до выдачи одноразовой функции применения.

Регистрируйте state во время bootstrap до `world.initialize()`. Action может менять свои данные через типизированный context. Не храните прямые mutable ссылки в асинхронной работе. После явного изменения через `mutable()` отметьте нужную секцию, чтобы сработал обычный barrier.

---

[← Features and bootstrap](15-features.md) · [Contents](index.md) · [Detailed state changes →](17-detailed-state.md)
