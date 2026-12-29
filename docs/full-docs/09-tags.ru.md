# Tags

[Полное руководство](README.ru.md) · API **0.4.0**

```ts
const dead = tag({ name: 'dead' });

// Регистрация: ecs.types.tag(dead).
entity.setTag(dead);

if (entity.has(dead)) {
    entity.delete(dead);
}
```

tag не имеет пользовательского value или ref. Используйте tag для признака сущности; для общего сервиса — resource, для операции/команды — event или state. setTag/delete запрещены внутри stable-прохода.

## Полный пример

```ts
// doc-check: data-tags-basics
import { all, createWorld, tag } from 'forge-ecs';

const visible = tag({ name: 'visible' });
const ecs = createWorld();

ecs.types.tag(visible);
ecs.initialize();

const first = ecs.newEntity();
const second = ecs.newEntity();

first.setTag(visible);

if (!first.has(visible) || second.has(visible)) {
    throw Error('Tags track presence per entity');
}

const count = ecs.query(all(visible))
    .count();

if (count !== 1) {
    throw Error('Tag query should select one entity');
}

if (!first.delete(visible) || first.delete(visible)) {
    throw Error('Delete reports whether the tag was present');
}

ecs.dispose();
```

Descriptor `tag()` создаёт уникальный тип-признак. Имя необязательно и нужно для
диагностики, оно не становится ключом доступа. Регистрируйте descriptor один раз на
мир через `ecs.types.tag(visible)`. Присутствие проверяется тем же `entity.has`, что
и для component, но `ref`, `set` и `ensure` для tag неприменимы.

| Операция             | Результат | Примечание                                                     |
| -------------------- | --------- | -------------------------------------------------------------- |
| `entity.setTag(def)` | `Entity`  | Добавляет признак, повторная установка не создаёт value        |
| `entity.has(def)`    | `boolean` | Проверяет наличие конкретного зарегистрированного descriptor-а |
| `entity.delete(def)` | `boolean` | Удаляет tag и сообщает, был ли он установлен                   |
| `query(all(def))`    | `Query`   | Выбирает сущности, где tag присутствует                        |

Tag участвует в структурном составе entity. Поэтому set/delete во время стабильного
query-прохода запрещены так же, как изменение component presence. Удаление сущности
снимает все её tags автоматически.

---

[← Запросы и все режимы обхода](08-queries.ru.md) · [Оглавление](README.ru.md) · [Multi-компоненты →](10-multi-components.ru.md)
