# Мир и время жизни сущностей

[Полное руководство](index.md) · API **0.5.0**

Мир владеет своими сущностями и задаёт время жизни их ID. Используйте сохранённый `EntityGID` для отложенной команды, связи или ссылки, которая переживёт текущую операцию. В этой главе разобрано, как reset, загрузка, удаление и повторное использование слотов влияют на идентичность.

```ts
const ecs = createWorld();

// Эквивалентное создание: new World().
ecs.initialize();

const entity = ecs.newEntity();
const gid = entity.gid;
const same = ecs.resolve(gid);

// Entity | undefined.
entity.destroy();
console.log(ecs.isAlive(gid)); // false.
ecs.dispose();
```

`Entity.id` — индекс слота. После destroy слот может быть переиспользован. Длительную ссылку храните как `EntityGID`, не как голое число id.

gid содержит `world: symbol`, `epoch`, `id`, `generation`. Identity мира предотвращает использование ссылки в чужом мире; generation — подмену удалённой сущности новым объектом того же id; epoch — использование прежних ссылок после reset/load. gid создаётся лениво, заморожен и не изменяется вслед за слотом.

| API                              | Результат и назначение                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------- |
| `ecs.newEntity()`                | Новая Entity                                                                                |
| `ecs.entityCount`                | Число живых сущностей; вычисляется обходом slots, не использовать без нужды в горячем цикле |
| `entity.id / generation / epoch` | Идентификаторы текущего lifetime, readonly                                                  |
| `entity.gid`                     | Неизменяемая внешняя ссылка                                                                 |
| `entity.isAlive`                 | Жив ли именно этот wrapper                                                                  |
| `entity.belongsTo(ecs)`          | Принадлежность экземпляру мира                                                              |
| `ecs.isAlive(gid)`               | Проверка полной ссылки                                                                      |
| `ecs.resolve(gid)`               | Живая Entity либо undefined                                                                 |
| `entity.destroy()`               | Удаление данных, связей и инвалидирование wrapper                                           |
| `ecs.reset()`                    | Очистка сущностей/событий с сохранением систем, ресурсов и state                            |
| `ecs.dispose()`                  | Закрытие всего мира; повторное закрытие безопасно                                           |

destroy устаревшей сущности своего мира не удалит новую сущность с тем же id. Обращения к данным старой entity отклоняются. Не создавайте wrappers и gid вручную, даже если соответствующие конструкторы/служебные методы экспортированы.

reset не означает «сбросить игру целиком»: значения state и owned resources сохраняются. Новую игру можно создавать отдельным World или явно сбрасывать доменные данные.

## Минимальный полный пример

```ts
// doc-check: data-world-lifetimes
import { createWorld } from '@forge-ecs/core';

const ecs = createWorld();

ecs.initialize();

const entity = ecs.newEntity();
const gid = entity.gid;

if (ecs.resolve(gid) !== entity || !entity.isAlive) {
    throw Error('New entity must resolve in its world');
}

entity.destroy();

if (ecs.resolve(gid) !== undefined || entity.isAlive) {
    throw Error('Destroyed lifetime must be stale');
}

ecs.dispose();
```

`createWorld()` возвращает ещё не инициализированный мир. `initialize()` открывает его
для работы. Descriptor-типы регистрируют до инициализации, после чего создают сущности.
Не полагайтесь на `id` как на долговечный идентификатор: он лишь адрес слота. Для
передачи между системами или хранения используйте `gid`, а перед применением разрешайте
его через исходный `ecs`.

| Операция          | Сигнатура                                                 | Семантика                                                                             |
| ----------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Создать           | `ecs.newEntity(...entries): Entity`                       | Создаёт слот и при наличии typed component entries устанавливает их                   |
| Пакетное создание | `ecs.newEntities(count, initializer?): readonly Entity[]` | Инициализатор получает `(entity, index)`; при его ошибке созданные сущности очищаются |
| Разрешить ссылку  | `ecs.resolve(gid): Entity \| undefined`                   | Возвращает текущий wrapper только для живого совпадающего lifetime                    |
| Проверить ссылку  | `ecs.isAlive(gid): boolean`                               | Проверяет world, epoch, id и generation                                               |
| Уничтожить        | `entity.destroy(): void`                                  | Удаляет компоненты, Multi и исходящие связи, затем инвалидирует wrapper               |
| Очистить мир      | `ecs.reset(): void`                                       | Удаляет сущности и очищает события, увеличивает epoch                                 |
| Закрыть мир       | `ecs.dispose(): void`                                     | Освобождает данные и ресурсы, после чего операции мира запрещены                      |

`Entity` — wrapper одного lifetime. `entity.isAlive` относится именно к этому wrapper,
а не к тому, занят ли сейчас тот же числовой слот. Сохранённый `gid` можно безопасно
проверять после удаления, тогда как обращения через устаревший wrapper к данным
выбрасывают ошибку. Не конструируйте `Entity` или `EntityGID` вручную.

---

[← Descriptors и типизация](04-descriptors-and-types.md) · [Оглавление](index.md) · [Обычные компоненты →](06-components.md)
