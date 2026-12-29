# Состояние

[Полное руководство](index.md) · API **0.4.0**

state предназначен для данных уровня feature: профиль игрока, хранилище, прогресс, настройки. Он не требует entity и не зависит от React.

```ts
// doc-check: state
import { createWorld, state, StateBase } from '@forge-ecs/core';

enum PlayerDirty {
    none = 0,
    health = 1,
    fuel = 2,
    all = health | fuel,
}

class PlayerState extends StateBase<PlayerDirty, { health: number; fuel: number }> {
    constructor() {
        super({ health: 100, fuel: 50 }, PlayerDirty.all);
    }

    setHealth(value: number): void {
        this.setField('health', value, PlayerDirty.health);
    }

    setFuel(value: number): void {
        this.setFieldApprox('fuel', value, PlayerDirty.fuel, 0.001);
    }
}

const playerState = state(PlayerState, { stableId: 'game.player.v1' });
const ecs = createWorld();

ecs.state.register(playerState);

const receiver = ecs.registerEventReceiver(playerState.changedEvent);

ecs.initialize();

const player = ecs.state.get(playerState);

player.setHealth(90);
player.setHealth(80);
player.setFuel(40);
ecs.state.dispatch();

let notifications = 0;

receiver.forEach((event) => {
    notifications++;

    if (event.value.dirty !== PlayerDirty.all) {
        throw Error('Dirty union');
    }

    if (event.value.state.read().health !== 80) {
        throw Error('state data');
    }
});

if (notifications !== 1 || ecs.getResource(playerState.resource) !== player) {
    throw Error('state alias');
}

ecs.dispose();
```

state descriptor автоматически даёт `changedEvent` и `resource` alias того же instance. get/tryGet сохраняют конкретный класс со всеми пользовательскими методами. register создаёт state, возвращает instance; повторная регистрация того же descriptor отклоняется. CoreState сам по себе допускает регистрацию до dispatch при открытом registry, но для проекта регистрируйте state на bootstrap.

## Отслеживание изменений с StateBase

| Метод                                          | Поведение                                                               |
| ---------------------------------------------- | ----------------------------------------------------------------------- |
| read()                                         | Shallow `Readonly<Data>`, живая ссылка                                  |
| mutable()                                      | Явный mutable-доступ; после ручной записи нужен markChanged             |
| setField(key, value, sections)                 | Protected typed setter; сравнение Object.is; возвращает факт изменения  |
| setFieldApprox(key, value, sections, epsilon?) | Protected числовой setter; конечные значения, epsilon≥0; default 0.0001 |
| markChanged(sections)                          | Объединяет dirty-биты                                                   |
| markAllDirty()                                 | Помечает объявленный all                                                |
| hasChanges()                                   | Есть pending dirty                                                      |
| clearDirty()                                   | Очищает dirty-маску; detailed накопления регулирует ваш batch           |
| debugVersion                                   | Число отметок изменений; не номер snapshot/кадра                        |
| debugDirtyMask                                 | Текущая unsigned 32-bit маска                                           |
| dispose()                                      | Переопределяемое освобождение своих данных                              |

Маска ограничена 32 битами и all, переданным в super. Биты вне all отклоняются до изменения поля. Для высшего бита и составных масок учитывайте unsigned-представление JS (`>>> 0`); не используйте enum как неограниченный набор секций.

`ecs.state.hasChanges`, `markAllDirty`, `dispatch` работают по всем зарегистрированным узлам. dispatch сначала отделяет pending batches всех state, затем отправляет их. Изменения, появившиеся во время отправки, остаются следующему barrier. Рекурсивный dispatch запрещён.

## Уведомления об изменениях

changedEvent содержит `{ state, dirty }`. state — **живая ссылка**, не исторический снимок полей. Два receiver могут прочитать её после дальнейших изменений и увидеть новые данные. Для журналирования/сетевой передачи отправляйте отдельный immutable payload.

Сохранение identity state instance не означает сохранение identity результата read после load: объект Data заменяется. Не держите старый `const data = state.read()` между загрузками; повторно запросите read у прежнего state instance.

Низкоуровневый CoreState может работать с вашим StateHost: host предоставляет sendEvent/setResource/deleteResource. Методы `CoreState.save(context)` и `prepareLoad(raw, context)` предназначены для интеграции формата; prepareLoad проверяет все схемы и возвращает одноразовую функцию применения. В обычной игре вызывайте World.save/load, чтобы одновременно восстановить entities, resources и gid. StateDef.options.onDelete, если задан, заменяет стандартный вызов state.dispose при закрытии; пользовательский callback сам отвечает за всё освобождение узла.

## Регистрация и безопасная мутация

`state(StateClass, { stableId })` создаёт descriptor напрямую из класса состояния без аргументов. Форма с factory `state(() => new StateClass(), { stableId })` остаётся доступной для создания с замыканием или дополнительной логикой. Каждому state descriptor нужен непустой `stableId`, по которому данные сопоставляются при загрузке snapshot. `world.state.register(def)` вызывает factory один раз для этого world, привязывает state к world host и возвращает конкретный instance. Повторный register того же descriptor в registry завершается ошибкой. `world.state.get(def)` требует существующий узел, `tryGet(def)` возвращает `undefined`, если descriptor ещё не зарегистрирован. Выбирайте get внутри кода с гарантированным bootstrap, а tryGet — при необязательной интеграции.

`read()` возвращает shallow-readonly view и живой объект данных. Это защита TypeScript от прямой записи на верхнем уровне, а не runtime freeze или deep immutable value. Изменять поля следует setter-ами StateBase или через `mutable()` с обязательным `markChanged(mask)` после ручной правки. Setter с `Object.is` не помечает повторное значение как изменённое; approximate setter также проверяет конечные числа и epsilon.

Dirty mask — unsigned 32-bit область битов. `all` задаётся вторым аргументом `StateBase` constructor и ограничивает разрешённые секции. `setField` и `setFieldApprox` являются protected convenience methods для наследника. `markChanged(mask)` применим после пакетной ручной мутации, а `markAllDirty()` полезен для полного refresh. Не делайте `clearDirty()` для обычного управления UI: очистка предназначена для механизма dispatch, а detailed state должен отдельно обслуживать detached batch.

`world.state.dispatch()` вручную выполняет barrier, когда приложение использует свой scheduling loop. В обычном цикле `world.update(dt)` и `world.late(dt)` уже вызывают его в конце соответствующей стадии. Перед dispatch CoreState отделяет batch каждого изменённого узла, поэтому изменения из callback переходят в следующий barrier. Вложенный dispatch запрещён. Если отправка падает, неотправленные batches возвращаются вместе с dirty mask, а ранее успешно отправленные события могут повториться при следующей попытке.

У `changedEvent` payload включает ссылку на state instance и маску `dirty`. Он сообщает факт и области изменения, но не хранит снимок Data. Если обработчик обязан получить историческое значение или запись для транспорта, сформируйте собственное событие с копией только нужных полей. Resource alias `state.resource` указывает на тот же instance. Не регистрируйте alias как второй owned resource, иначе появится лишняя ответственность за lifetime.

Во время snapshot load identity state instance сохраняется, а Data заменяется. Derived cache можно перестроить в `onRestored()`; прежние ссылки, полученные через `read()`, после этого относятся к старому объекту. Читайте заново. `StateDef.options.onDelete` заменяет стандартный вызов `state.dispose()` при удалении узла, поэтому пользовательский callback должен сам вызвать нужную очистку.

---

[← Модули логики и запуск мира](15-features.md) · [Оглавление](index.md) · [Подробные изменения состояния →](17-detailed-state.md)
