# Дескрипторы и типы

[Полное руководство](index.md) · API **0.4.0**

Descriptors служат стабильными ключами регистрации типов и связывают runtime identity с TypeScript-формой данных. Объявляйте их на уровне модуля, чтобы все системы использовали одну и ту же идентичность. Descriptor — уникальный объект, одновременно содержащий runtime identity и TypeScript-тип данных:

```ts
const Position = component(() => {
    return { x: 0, y: 0 };
});
const Enemy = tag();
```

Два вызова `component`, даже с одинаковыми полями и именами, создают **разные типы компонентов** для ECS. Определяйте descriptors один раз на уровне модуля и импортируйте их в системы. Не создавайте `component(...)` внутри update.

Обращение выполняется через `position`, не через строку `"position"`. Необязательный `name` нужен отладке, `stableId` — JSON-схеме сохранения. Внутренние `key: symbol` и `runtimeId` не являются пользовательскими id или форматом сохранения.

```ts
const Position = component(
    () => {
        return { x: 0, y: 0 };
    },
    {
        name: 'position',
        stableId: 'game.position.v1',
    },
);
```

Выводятся типы factory, параметров set, ref, событий, ресурсов, state и callback-аргументов Query. `NoInfer` и инвариантный token препятствуют расширению типа из ошибочного значения.

```ts
entity.set(position, { x: 1, y: 2 });
// entity.set(position, { x: "1", y: 2 }); // Ошибка TypeScript.
// entity.ref(position).speed = 5;           // Неизвестное поле.
```

TypeScript не доказывает наличие компонента или актуальность entity во времени. Это проверяет runtime. Тип `number` также не доказывает целочисленность или диапазон I32: проверка выполняется checked numeric API.

Все value-descriptors поддерживают `name`, `stableId`, `clone`, `onAdd`, `onDelete`, `codec` по своему контракту. Для событий ownership отличается от компонентов: `clone` работает на send, component lifecycle hooks не вызываются.

## Три разных идентификатора

| Значение       | Назначение                                    | Можно ли использовать как формат сохранения |
| -------------- | --------------------------------------------- | ------------------------------------------- |
| Сам descriptor | Доступ к данным и связанный с ним TS-тип      | Нет, это runtime-объект                     |
| `name`         | Читаемая подпись при диагностике              | Нет, одинаковые имена разрешены             |
| `stableId`     | Ключ зарегистрированной схемы в JSON snapshot | Да, его задаёт и поддерживает приложение    |

Внутренний `runtimeId` удобен реализации для быстрых таблиц. Он зависит от создания descriptors в процессе и не заменяет `stableId`. Entity id и `entity.gid` тоже не являются идентификаторами схем.

## Одинаковые поля не объединяют descriptors

```ts
// doc-check: core-descriptor-identity
import { component, createWorld } from '@forge-ecs/core';

const Position = component(
    () => {
        return { x: 0 };
    },
    { name: 'position' },
);
const AnotherPosition = component(
    () => {
        return { x: 0 };
    },
    { name: 'position' },
);
const ecs = createWorld();

ecs.types.component(Position)
    .component(AnotherPosition);
ecs.initialize();

const entity = ecs.newEntity()
    .set(Position, { x: 10 });

if (!entity.has(Position) || entity.has(AnotherPosition)) {
    throw new Error('Descriptors должны быть независимыми');
}

ecs.dispose();
```

Распространённая ошибка — вызывать factory descriptor в функции, которая выполняется каждый кадр. Вместо доступа к прежнему компоненту она каждый раз создаёт новый ключ. Правильный descriptor объявляется один раз и экспортируется из модуля схем.

## Что проверяет компилятор, а что runtime

Компилятор связывает descriptor с формой данных, tuple аргументов query и payload события. Например, `set(position, value)` не должен выводить более широкий тип `position` из ошибочного `value`.

Runtime проверяет актуальность entity, принадлежность миру, presence компонента, structural guards и диапазон checked numeric-значений. Приведение `as` не выполняет эти проверки и не делает устаревшую ссылку безопасной. Readonly-представления обычных объектов поверхностные: вложенная коллекция не становится immutable сама собой.

---

[← Первый работающий пример](03-quick-start.md) · [Оглавление](index.md) · [Мир и время жизни сущностей →](05-world-and-entities.md)
