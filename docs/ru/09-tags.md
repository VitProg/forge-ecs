# Теги

[Полное руководство](index.md) · API **0.4.0**

Теги — признаки сущности без собственных данных. Например, `Dead` отмечает погибших, а `Selected` — выбранных. По тегу можно включать сущность в обработку или исключать её из запроса.

```ts
const Dead = tag({ name: 'dead' });

// Register the tag with ecs.types.tag(Dead) before use.
entity.setTag(Dead);

if (entity.has(Dead)) {
    entity.delete(Dead);
}
```

tag не имеет пользовательского value или ref. Используйте tag для признака сущности; для общего сервиса — resource, для операции/команды — event или state. setTag/delete запрещены внутри stable-прохода.

## Полный пример

```ts
// doc-check: data-tags-basics
import { all, createWorld, tag } from '@forge-ecs/core';

const Visible = tag({ name: 'visible' });
const ecs = createWorld();

ecs.types.tag(Visible);
ecs.initialize();

const first = ecs.newEntity();
const second = ecs.newEntity();

first.setTag(Visible);

if (!first.has(Visible) || second.has(Visible)) {
    throw Error('Tags track presence per entity');
}

const count = ecs.query(all(Visible))
    .count();

if (count !== 1) {
    throw Error('Tag query should select one entity');
}

if (!first.delete(Visible) || first.delete(Visible)) {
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

[← Запросы и все режимы обхода](08-queries.md) · [Оглавление](index.md) · [Multi-компоненты →](10-multi-components.md)
