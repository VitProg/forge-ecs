# Multi-компоненты

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Полное руководство](index.md) · API **0.4.0**

Повторяемые записи подходят для попаданий, накопленных команд и небольших наборов данных у сущности:

```ts
// doc-check: multi-and-links
import { all, createWorld, multiComponent, relation } from 'forge-ecs';

const hit = multiComponent(() => {
    return { amount: 0 };
});
const ownerRelation = relation({ onTargetDelete: 'remove' });
const ecs = createWorld();

ecs.types.multi(hit)
    .relation(ownerRelation);
ecs.initialize();

const ownerEntity = ecs.newEntity();
const rock = ecs.newEntity()
    .link(ownerRelation, ownerEntity);
const hits = rock.multi(hit);

hits.add({ amount: 10 });
hits.add({ amount: 20 });

let damage = 0;

ecs.query(all(hit))
    .forEach((entity) => {
        const values = entity.multi(hit);

        for (let i = 0; i < values.length; i++) {
            damage += values.get(i).amount;
        }

        values.clear();
    });

if (damage !== 30 || ecs.sources(ownerRelation, ownerEntity).length !== 1) {
    throw Error('Multi/links');
}

ownerEntity.destroy();

if (rock.targets(ownerRelation).length !== 0) {
    throw Error('relation cleanup');
}

ecs.dispose();
```

| MultiValue API       | Назначение                                                            |
| -------------------- | --------------------------------------------------------------------- |
| length               | Активное число записей                                                |
| add(value?)          | Копирует запись; без value использует factory; возвращает свою запись |
| get(index)           | mutable-запись; неверный индекс — RangeError                          |
| remove(index, true)  | Удаление с сохранением порядка и сдвигом                              |
| remove(index, false) | На место удалённой переносится последняя запись                       |
| clear()              | Удаление всех записей и cleanup                                       |
| values()             | Новый массив активных ссылок, не deep copy                            |

`entity.multi(def)` создаёт контейнер, если его нет. Даже пустой созданный контейнер означает присутствие Multi-типа для all. clear очищает записи, но не удаляет сам тип с entity; для этого нужен `entity.delete(hit)`.

Контейнер связан с lifetime entity и своего прикрепления. Удалённый view не оживает при повторном Multi. Внутренний массив и простые записи могут переиспользоваться; не храните get/values references после remove/clear. clone/onAdd/onDelete имеют те же задачи владения, что у обычных компонентов. Наличие reuse не означает гарантию zero allocation.

---

## Операции над записями

`multiComponent(create, options?)` задаёт фабрику записей и lifecycle descriptor,
а `ecs.types.multi(def)` регистрирует тип. Вызов `entity.multi(def)` возвращает
контейнер конкретного прикрепления. Первый вызов может изменить состав entity, поэтому
не вызывайте его внутри stable/columns callback, если контейнер ещё не создан.

| API                                    | Сигнатура       | Семантика                                                                |
| -------------------------------------- | --------------- | ------------------------------------------------------------------------ |
| `entity.multi(def)`                    | `MultiValue<T>` | Возвращает прикреплённый контейнер, создавая его при отсутствии          |
| `values.add(value?)`                   | `T`             | Создаёт/копирует запись и запускает lifecycle добавления                 |
| `values.get(index)`                    | `T`             | Возвращает mutable запись; индекс проверяется                            |
| `values.remove(index, ordered = true)` | `void`          | При `true` сдвигает хвост, при `false` заполняет дырку последней записью |
| `values.clear()`                       | `void`          | Удаляет все активные записи и пытается выполнить cleanup каждой          |
| `values.values()`                      | `readonly T[]`  | Возвращает новый массив ссылок на активные записи                        |

`values()` защищает внутренний backing array, но не копирует записи. `clone` descriptor-а
используется для входных значений и копирования сущностей, а `onDelete` вызывается для
удаляемых записей. Если hook бросает исключение при очистке, остальные cleanup hooks
всё равно выполняются, затем выбрасывается `AggregateError`. Lifecycle hooks должны
быть синхронными и не выполнять запрещённые структурные изменения мира.

[← Tags](09-tags.md) · [Оглавление](index.md) · [Связи →](11-relations-and-graphs.md)
