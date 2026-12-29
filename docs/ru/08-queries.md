# Запросы и все режимы обхода

[Полное руководство](index.md) · API **0.4.0**

Запросы выбирают сущности по данным и тегам, которые нужны текущей операции. Используйте их в системах вместо ручного обхода всех сущностей, а режим обхода выбирайте по нужным данным и требованиям к стабильности структуры. Ниже сравниваются фильтры, callback-и и guards мутации.

```ts
const moving = ecs.query(all(position, velocity), none(dead));
```

Корневые фильтры Query объединяются логическим И. all требует все перечисленные типы, none исключает любой из перечисленных, any требует хотя бы один. Поддержаны components, tags, Multi, relations. Query без условий выбирает все живые entities. Компонентный Added/Changed/Mut tracking пока не реализован.

## Логические операторы

```ts
// doc-check: logical-queries
import { all, any, and, or, not, component, createWorld, tag } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});
const Melee = tag();
const Ranged = tag();
const Dead = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .tag(Melee)
    .tag(Ranged)
    .tag(Dead);
ecs.initialize();

const fighter = ecs.newEntity([Position, { x: 1 }])
    .setTag(Melee)
    .setTag(Ranged);
const query = ecs.query(and(all(Position), any(Melee, Ranged)), not(all(Dead)));

query.forEachComponents((position) => {
    position.x++;
});

if (query.count() !== 1 || fighter.read(Position).x !== 2) {
    throw Error('No duplicate or matches');
}

const either = ecs.query(or(all(Melee), all(Ranged)));

if (
    either.first() !== fighter ||
    either.one() !== fighter ||
    !either.contains(fighter.gid)
) {
    throw Error('Terminals');
}

fighter.setTag(Dead);

if (query.any()) {
    throw Error('Invalidation');
}

ecs.dispose();
```

| Фильтр                     | Значение                                                       |
| -------------------------- | -------------------------------------------------------------- |
| all(A, B)                  | Присутствуют A и B                                             |
| none(A, B)                 | Отсутствуют оба                                                |
| any(A, B)                  | Есть A либо B, в том числе оба                                 |
| and(filter1, filter2, ...) | Выполнены все вложенные условия                                |
| or(filter1, filter2, ...)  | Выполнено хотя бы одно условие, entity обрабатывается один раз |
| not(filter)                | Условие ложно для живой entity                                 |

Пустые all/none/and истинны; пустые any/or ложны. not дополняет условие относительно живых entities, а не неиспользуемых slots. Вложенность задаётся явными функциями, без фиксированного набора перегрузок по числу фильтров.

## Матрица API

| Метод Query             | Callback                                 | storage                           | Структурные изменения       |
| ----------------------- | ---------------------------------------- | --------------------------------- | --------------------------- |
| forEach                 | `(entity) => void`                       | Object и numeric                  | Snapshot-семантика          |
| forEachComponents       | `(p, v, ...) => void`                    | Object, numeric и смешанный выбор | Snapshot-семантика          |
| forEachStable           | `(entity) => void`                       | Object и numeric                  | Запрещены на время прохода  |
| forEachStableComponents | `(p, v, ...) => void`                    | Object, numeric и смешанный выбор | Запрещены на время прохода  |
| forEachColumns          | `(ids, pColumns, vColumns, ...) => void` | Только numeric-компоненты         | Запрещены на время callback |

forEach/forEachStable нужны, когда обработчику необходимы entity/gid или дополнительные методы. Components-варианты удобны для обработки данных без повторных ref. Columns убирает per-entity callback и accessor-объекты из внутреннего цикла.

```ts
moving.forEach((entity) => {
    entity.ref(position).x += entity.read(velocity).x * dt;
});
moving.forEachComponents((p, v) => {
    p.x += v.x * dt;
});
moving.forEachStable((entity) => {
    entity.ref(position).x += entity.read(velocity).x * dt;
});
moving.forEachStableComponents((p, v) => {
    p.x += v.x * dt;
});
```

## Порядок callback-аргументов

Аргументы Components/Columns соответствуют **гарантированным component descriptors из корневых all и all внутри and** в порядке объявления. Tags/Multi/relations только фильтруют. any/or/not и graph filters не добавляют data-параметры, даже если внутри веток встречается all: такой компонент может отсутствовать.

```ts
ecs.query(all(active, position), all(velocity), none(dead))
    .forEachComponents((p, v) => {
        /* p — position, v — velocity */
    });
```

При отсутствии all-компонентов Components-callback получает 0 аргументов. forEachColumns требует хотя бы один numeric-компонент и не допускает обычные object-компоненты в all; tags/Multi/relations как фильтры допустимы. Не расширяйте тип descriptors до общей нетипизированной коллекции, если хотите сохранить точный вывод tuple.

query(or(all(P), all(V))) не передаёт p/v как обязательные аргументы. Используйте Entity callback с tryGet либо вынесите обязательный all(P) наружу: query(all(P), or(all(V), all(A))) передаст только p. Даже одинаковый all(P) в обеих or-ветках автоматически не выводится как гарантированный: для ясного API пишите его явно снаружи.

## Snapshot-семантика forEach и forEachComponents

В начале прохода фиксируются кандидаты. Созданные внутри callback или ставшие подходящими после изменения фильтра сущности попадут только в следующий проход. Удалённые/переставшие подходить пропускаются. Новый wrapper на переиспользованном id не заменяет старого кандидата.

Если будущему кандидату сделать set компонента, forEachComponents передаст его актуальное значение, а не удалённую cached-ссылку. Вложенный Query, в том числе тот же экземпляр, получает собственный курсор и не перезаписывает snapshot внешнего прохода.

Мутации не откатываются при исключении callback. В forEachComponents нельзя продолжать применять ранее полученный `p`, если внутри этого же callback вы удалили/заменили его компонент через другой доступ к entity.

## Stable-контракт

Блокировка структурных операций действует на **весь мир**, включая вызовы из вложенных запросов и hooks. Нельзя создать/удалить entity, add/ensure/set/delete компоненты, менять tags/relations или создавать новый Multi-контейнер. Операция отклоняется до component lifecycle hooks; даже повторный add уже существующего компонента является запрещённым запросом.

Можно менять значения полей, читать данные, отправлять события, работать с ресурсами и state. Уже полученный Multi-контейнер имеет свой API записей; это не разрешение менять entity composition. Для предсказуемого pipeline накопление/применение команд лучше выполнять отдельными системами.

Блокировка снимается в finally, включая исключение callback. Вложенный обычный forEach не ослабляет внешний stable guard. Нельзя сохранять callback и исполнять его асинхронно: API рассчитан на синхронные проходы.

## Кэширование

Одинаковые запросы разделяют prepared binding. Между структурными изменениями переиспользуются matching entities/IDs и при необходимости ссылки на компоненты. Поле `p.x += ...` cache не инвалидирует; newEntity/destroy/изменение presence/set replacement/reset/load — инвалидируют.

Первый проход после изменения включает построение cache. Последующие steady-state проходы дешевле. Не переносите цифры прогретого microbenchmark на кадр со спавном и разрушением без измерения rebuild. Можно сохранить Query один раз при регистрации системы; создавать тысячи уникальных фильтров без необходимости не стоит.

## where, поиск и пакетные операции Query

where не входит в membership cache: поля проверяются заново при каждом проходе и терминальном вызове. Последовательные where соединяются И, с коротким замыканием. Предикат должен быть синхронным boolean и без побочных эффектов. На время его проверки structural calls блокируются даже в обычном forEach; записи полей библиотека не замораживает, поэтому чистоту предиката обеспечивает приложение.

```ts
// doc-check: where-and-terminals
import { all, createWorld, I32, numericComponent } from '@forge-ecs/core';

const Energy = numericComponent({ value: I32 });
const ecs = createWorld();

ecs.types.component(Energy);
ecs.initialize();

const values = ecs.newEntities(4, (entity, index) => {
    return entity.set(Energy, { value: index });
});
const query = ecs.query(all(Energy))
    .where((entity) => {
        return entity.read(Energy).value >= 2;
    });

if (query.count() !== 2 || query.one() !== undefined) {
    throw Error('Count/One');
}

query.forEachColumns((ids, energy) => {
    for (const id of ids) {
        energy.value[id] = 0;
    }
});

if (query.any()) {
    throw Error('Where must see changed values');
}

values[0]!.ref(Energy).value = 10;

if (query.first() !== values[0] || query.one() !== values[0]) {
    throw Error('Fresh predicate');
}

ecs.dispose();
```

| Метод                           | Поведение                                                                 |
| ------------------------------- | ------------------------------------------------------------------------- |
| count() / entitiesCount()       | Число подходящих entities; без where использует актуальный cache          |
| any()                           | Есть хотя бы одна; короткое замыкание                                     |
| first()                         | Первая entity либо undefined                                              |
| one()                           | Entity только при ровно одном результате, иначе undefined                 |
| contains(Entity/gid)            | Проверка актуального фильтра; stale своего мира=false, foreign=ошибка     |
| toArray() / entities()          | Копия массива wrappers; при ручном foreach lifetime заново не проверяется |
| add(P, V)                       | ensure на каждой подходящей entity                                        |
| set(P, value)                   | Отдельная descriptor-копия для каждой entity                              |
| delete(P, tag, Multi, relation) | Cleanup всех выбранных типов/кандидатов, ошибки hooks объединяются        |
| setTag(tag, ...)                | Устанавливает признаки                                                    |
| clone(...types)                 | Клонирует starting snapshot, новые clones не включаются в этот batch      |
| destroy()                       | Удаляет snapshot подходящих entities                                      |

add/set/delete/setTag возвращают число обработанных entities, а не число изменённых полей/компонентов. clone возвращает массив новых entities, destroy — число удалённых из выбранного набора. add/set могут остановиться на ошибке hook с частичным результатом; автоматического rollback всех прежних entities нет. Ошибка самого where прерывает проход. Batch-mutations нельзя запускать внутри stable/columns, даже если результат пустой.

where с forEachColumns строит новый список подходящих IDs на каждый проход. Он сохраняет типы колонок, но добавляет predicate/selection стоимость и не эквивалентен чистому column kernel из benchmark. Для безопасного ручного обхода с мутациями предпочтительнее forEach, а не foreach по ранее полученному toArray.

## Итераторы

`query.iterate()` и `[Symbol.iterator]()` лениво создают snapshot при первом `next()`.
Сущности, созданные или повторно появившиеся после этого момента, в текущий проход
не попадают. Перед каждым yield повторно проверяются актуальный состав и `where`, а
значения компонентов читаются непосредственно перед выдачей.

`for (const entity of query)` выдаёт `Entity`. `query.iterateComponents()` выдаёт
отдельный readonly tuple `[Entity, ...mandatory component values]` для каждой сущности.
`forEachEntityComponents((entity, position, velocity) => {})` и стабильная
`forEachStableEntityComponents` вызывают callback синхронно и передают те же значения
отдельными аргументами.

Между `yield` итератора нет structural guard. Компонентные refs имеют тот же lifetime,
что и refs обычного `forEachComponents`. `reset` и `load` инвалидируют уже начатый
итератор. После `dispose` следующий `next()` выбрасывает ошибку. Ранний выход через
`break` не оставляет guard. Итератор удобен для последовательного чтения, но создаёт
объекты итерации и tuple, поэтому для него нет отдельной оценки производительности.

```ts
// doc-check: iterators-full
import { all, component, createWorld } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});
const Velocity = component(() => {
    return { x: 0 };
});
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity);
ecs.initialize();

const entity = ecs.newEntity();

entity.set(Position, { x: 0 });
entity.set(Velocity, { x: 1 });

const query = ecs.query(all(Position, Velocity));

for (const current of query) {
    current.ref(Position).x += current.read(Velocity).x;
}

for (const [current, p, v] of query.iterateComponents()) {
    p.x += v.x;
}

query.forEachEntityComponents((current, p, v) => {
    p.x += v.x;
});

ecs.dispose();
```

---

## Сигнатуры обхода и выбор режима

| Вызов                                           | Callback / результат                             | Выбор для задачи                                                                |
| ----------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------- |
| `query.forEach(callback)`                       | `(entity: Entity) => void`                       | Нужен gid, методы Entity или составные проверки                                 |
| `query.forEachComponents(callback)`             | `(...values: T[]) => void`                       | Только гарантированные component values, обычный snapshot проход                |
| `query.forEachEntityComponents(callback)`       | `(entity, ...values) => void`                    | Entity и values должны быть доступны в одном callback                           |
| `query.forEachStableEntityComponents(callback)` | `(entity, ...values) => void`                    | Требуется запрет структурных изменений во всём мире                             |
| `query.forEachColumns(callback)`                | `(ids, ...columns) => void`                      | Все выбранные обязательные components numeric, kernel сам проходит matching IDs |
| `query.iterate()`                               | `IterableIterator<Entity>`                       | Пошаговое чтение с ленивым snapshot на первом `next()`                          |
| `query.iterateComponents()`                     | `IterableIterator<readonly [Entity, ...values]>` | Итерация с новым tuple и обязательными values                                   |
| `query.where(predicate)`                        | `Query<T>`                                       | Новый query с живой проверкой данных на каждом проходе                          |
| `query.first()` / `one()`                       | `Entity                                          | undefined`                                                                      | Первый результат или единственный результат соответственно |

`where` не меняет starting presence-предикатов и не попадает в membership cache.
Предикат вызывается заново для каждого текущего кандидата. Изменение полей может поэтому
влиять уже на следующий проход тем же Query. Сам predicate синхронный и исполняется под
структурной защитой, но библиотека не запрещает менять объектные поля из predicate.
Сохраняйте его чистым, чтобы результат не зависел от порядка обхода.

Итератор фиксирует кандидатов при первом `next()`, не при вызове `iterate()`. Между
вызовами `next()` structural guard не удерживается, поэтому код потребителя может
модифицировать world, но reset/load сбрасывают поколение итерации. Не храните yielded
component refs дольше соответствующего component lifetime. Callback-обходы выполняются
синхронно и не поддерживают async callback.

[← Числовые компоненты](07-numeric-components.md) · [Оглавление](index.md) · [Теги →](09-tags.md)
