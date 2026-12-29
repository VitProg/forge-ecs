# Обычные компоненты

[Полное руководство](index.md) · API **0.4.0**

Компоненты хранят данные сущностей, которые системы читают и меняют, например позицию или здоровье. Поведение остаётся в системах, а компоненты описывают нужные им данные. Компонент определяется factory, которая должна создавать независимые данные:

```ts
const Health = component(() => {
    return { current: 100, max: 100 };
});
// До использования: ecs.types.component(Health).
const health = entity.add(Health);

health.current -= 10;
```

| Метод Entity      | Поведение                                                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| `add(def)`        | Если отсутствует, вызывает factory и onAdd; возвращает mutable-данные. При повторе возвращает существующие |
| `ensure(def)`     | Добавляет defaults только при отсутствии, возвращает Entity для chaining                                   |
| `set(def, value)` | Копирует входные данные и устанавливает/заменяет компонент; возвращает Entity                              |
| `ref(def)`        | mutable-данные существующего компонента; отсутствие — ошибка                                               |
| `read(def)`       | Те же данные с shallow Readonly на уровне TypeScript                                                       |
| `tryGet(def)`     | mutable-данные либо undefined                                                                              |
| `has(def)`        | Наличие зарегистрированного component/tag/Multi/relation                                                   |
| `delete(def)`     | Удаляет компонент, возвращает факт удаления                                                                |

Для изменения отдельных полей предпочтительнее `ref`, не повторный set:

```ts
entity.ref(health).current = 80;
```

## Самостоятельный пример

```ts
// doc-check: data-components-basics
import { component, createWorld } from '@forge-ecs/core';

type Position = {
    x: number;
    y: number;
};

const Position = component<Position>(() => {
    return { x: 0, y: 0 };
});
const ecs = createWorld();

ecs.types.component(Position);
ecs.initialize();

const player = ecs.newEntity();
const position = player.add(Position);

position.x += 3;

if (player.read(Position).x !== 3) {
    throw Error('Component reference should update stored data');
}

player.set(Position, { x: 40, y: 80 });

if (player.tryGet(Position)?.y !== 80) {
    throw Error('set should replace component data');
}

player.delete(Position);
ecs.dispose();
```

Factory задаёт независимое значение по умолчанию для каждого добавления. Descriptor
регистрируется в `ecs.types`, а операции над значением доступны через entity. Сигнатуры
ниже опускают generic-параметры, выводимые из descriptor.

| Метод          | Сигнатура                                             | Когда применять                                                      |
| -------------- | ----------------------------------------------------- | -------------------------------------------------------------------- |
| `add`          | `entity.add(def): T`                                  | Получить существующее значение или создать default и вызвать `onAdd` |
| `ensure`       | `entity.ensure(def): Entity`                          | Убедиться в наличии без замены текущего значения                     |
| `set`          | `entity.set(def, value): Entity`                      | Заменить значение после descriptor-копирования и валидации           |
| `ref` / `read` | `entity.ref(def): T`, `entity.read(def): Readonly<T>` | Получить существующее значение; отсутствие приводит к ошибке         |
| `tryGet`       | `entity.tryGet(def): T \| undefined`                  | Проверить наличие и прочитать без исключения                         |
| `delete`       | `entity.delete(def): boolean`                         | Удалить и выполнить lifecycle cleanup                                |

`read` даёт только shallow `Readonly` для TypeScript. Оно не создаёт неизменяемую копию
и не замораживает вложенные объекты. `set` копирует вход по `clone` descriptor-а либо
поверхностно, затем сохраняет копию, поэтому дальнейшая замена полей входного объекта
не является способом изменить компонент. Уже полученный обычный component ref после
удаления остаётся JavaScript-объектом, однако больше не является хранимым значением.

set — замена lifetime компонента: прежний ondelete → новый onAdd, инвалидирование query data cache. Это структурная операция даже при одинаковом наборе типов. В стабильном проходе set запрещён, включая запись численно равного значения.

## Копирование и вложенные данные

Без `clone` set копирует только верхний уровень. Вложенные объекты остаются общими. Для собственного владения задайте clone:

```ts
const Inventory = component(
    () => {
        return { items: [] as number[] };
    },
    {
        clone: (value) => {
            return { items: [...value.items] };
        },
    },
);
```

read не вызывает deep freeze. Мутация вложенного массива остаётся возможной, а `Readonly<T>` защищает верхний уровень только на этапе компиляции. Сохранённый обычный JS ref после delete не становится магически проверяемым handle: сам объект всё ещё существует, но больше не принадлежит ECS. Не используйте такие ссылки после удаления/set/reset/load.

## Lifecycle

`onAdd` приобретает runtime-ресурс, `onDelete` освобождает его. Factory/clone/codec должны подготавливать данные без native ownership. Hook onDelete обязан переносить частично выполненный onAdd: при его исключении запускается rollback cleanup.

Для компонентов с ресурсами используйте явные поля, например `handle: handle | undefined`, и отдельный codec, который сохраняет только логические данные. Не сериализуйте графический или физический handle.

## Несколько компонентов, batch и копирование

Пары descriptor/value сохраняют типы каждого компонента:

Union descriptor сначала нужно сузить: значение для одного из возможных типов не доказывает соответствие выбранному runtime token. Положительные и отрицательные проверки выполняются также через declarations установленного архива.

```ts
// doc-check: batch-copy
import {
    all,
    component,
    createWorld,
    I32,
    multiComponent,
    numericComponent,
    tag,
} from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});
const Score = numericComponent({ value: I32 });
const items = multiComponent(() => {
    return { id: 0 };
});
const Active = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .component(Score)
    .multi(items)
    .tag(Active);
ecs.initialize();

const original = ecs.newEntity([Position, { x: 5 }], [Score, { value: 10 }]);

original.setMany([Position, { x: 7 }], [Score, { value: 20 }]);
original.multi(items)
    .add({ id: 42 });
original.setTag(Active);

const clone = original.clone();

clone.ref(Position).x = 99;

if (original.read(Position).x !== 7) {
    throw Error('Independent component copy');
}

const destination = ecs.newEntity();

original.copyTo(destination, Position, Score);
destination.copyFrom(original.gid, items);

const batch = ecs.newEntities(3, (entity, index) => {
    entity.setMany([Position, { x: index }], [Score, { value: index }]);
});

ecs.query(all(Score))
    .where((entity) => {
        return entity.read(Score).value < 3;
    })
    .setTag(Active);

if (
    batch.some((entity) => {
        return !entity.has(Active);
    })
) {
    throw Error('Query batch');
}

if (ecs.destroyEntities(batch) !== 3) {
    throw Error('Batch destruction');
}

ecs.dispose();
```

| API                                                  | Результат и контракт                                                                     |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| ecs.newEntity([P, value], [V, value])                | Создаёт entity с несколькими typed компонентами                                          |
| entity.setMany([P, value], ...)                      | Подготавливает копии всех values до первой замены; возвращает entity                     |
| entity.addMany(P, V)                                 | ensure для нескольких типов, не заменяет существующие values                             |
| entity.deleteMany(P, tag, Multi, relation)           | Число удалённых уникальных типов; cleanup остальных типов продолжается после ошибки hook |
| entity.hasAll(P, V) / hasAny(P, V)                   | Все/хотя бы один зарегистрированный тип; пустой hasAll=true, hasAny=false                |
| ecs.newEntities(count, initializer?)                 | Массив новых entities; initializer получает entity/index                                 |
| ecs.getEntities()                                    | Независимый массив всех живых wrappers                                                   |
| ecs.destroyEntities(iterable)                        | Уникальные Entity/gid; stale своего мира пропускаются, foreign отклоняется до удаления   |
| ecs.destroyAllEntities()                             | Удаляет все entities, сохраняет системы/state/resources; не сбрасывает epoch как reset   |
| entity.clone(...types) / ecs.clone(source, ...types) | Новая entity; без списка копируются все присутствующие типы                              |
| entity.copyTo(target, ...types)                      | Копирует в Entity/gid, возвращает target Entity                                          |
| entity.copyFrom(source, ...types)                    | Копирует в текущую entity, возвращает this                                               |
| ecs.copy(source, target, ...types)                   | World-фасад с Entity/gid аргументами                                                     |
| ecs.cloneEntities(iterable, ...types)                | Уникальные источники из starting snapshot                                                |

clone/copy включают components, numeric components, tags, multi (даже пустой прикреплённый контейнер) и исходящие relations. Для значений вызывается descriptor.clone либо shallow copy; каждый Multi item клонируется один раз. Входящие связи других entities, resources, state и receivers не копируются. Дополнительные типы target сохраняются; выбранный тип, которого нет у source, пропускается. Self-copy ничего не меняет.

**Это копирование entity, не глубокое клонирование графа.** Цели links сохраняются, включая ссылку source на саму себя: clone будет ссылаться на original source. Для независимого дерева нужен доменный двухэтапный remap. Не копируйте принадлежащие native handles shallow: clone hook готовит логические данные, onAdd приобретает отдельный ресурс.

При ошибке clone/newEntity с values новая entity удаляется. newEntities/cloneEntities освобождают созданные ими entities при последующей ошибке batch. Побочные изменения других entities из пользовательских hooks не откатываются.

setMany/copyTo проверяют и отделяют данные до первой замены; во время clone hooks structural calls запрещены. Это не транзакция применения: ошибка onAdd после удаления старого target-компонента может оставить target без него. Невалидный numeric record на этапе общей подготовки не меняет прежние компоненты.

destroyEntities пытается выполнить cleanup всех выбранных entities, объединяя ошибки. Возвращаемое число включает выбранные entities, удалённые каскадом других выбранных targets; не включает посторонние каскадные entities вне исходного набора. Все mutating batch API запрещены внутри stable/columns, включая пустые операции.

---

[← Мир и время жизни сущностей](05-world-and-entities.md) · [Оглавление](index.md) · [Числовые компоненты →](07-numeric-components.md)
