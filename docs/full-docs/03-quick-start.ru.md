# Первый работающий пример

[Полное руководство](README.ru.md) · API **0.4.0**

В этом примере создадим мир с сущностями, у которых есть позиция и скорость, и обновим их в системе.

```ts
// doc-check: quick-start
import { all, component, createWorld, none, tag } from 'forge-ecs';

const position = component(() => {
    return { x: 0, y: 0 };
});
const velocity = component(() => {
    return { x: 0, y: 0 };
});
const dead = tag();
const ecs = createWorld();

ecs.types.component(position)
    .component(velocity)
    .tag(dead);
ecs.systems.addUpdate((dt, world) => {
    world.query(all(position, velocity), none(dead))
        .forEachStableComponents((p, v) => {
            p.x += v.x * dt;
            p.y += v.y * dt;
        });
});
ecs.initialize();

const ship = ecs
    .newEntity()
    .set(position, { x: 10, y: 20 })
    .set(velocity, { x: 6, y: 0 });

ecs.update(0.5);

if (ship.read(position).x !== 13) {
    throw Error('Проверка движения');
}

ecs.dispose();
```

Сначала определяем типы, регистрируем их и системы, затем вызываем initialize. Далее host создаёт сущности и вызывает стадии. Компоненты можно использовать и до initialize, но запросы и кадровые стадии требуют инициализированного мира; обычный bootstrap лучше выполнять в показанном порядке.

## Что делает каждый шаг

1. `component` описывает factory начальной записи и выводит её TS-тип. Значения ещё не принадлежат конкретной entity.
2. `ecs.types` связывает descriptors с хранилищами данного мира. Один descriptor можно зарегистрировать в независимых мирах, сами записи при этом не разделяются.
3. `addUpdate` сохраняет callback системы. Он будет вызван при `ecs.update`, а не во время регистрации.
4. `initialize` выполняет bootstrap features и lifecycle систем. После него доступны queries и кадровые стадии.
5. `set` создаёт или заменяет данные конкретной entity. Query выбирает сущности, у которых есть оба обязательных компонента и отсутствует `dead`.
6. `forEachStableComponents` даёт готовые записи. В примере меняются поля; создания и удаления сущностей внутри этого callback нет.
7. `dispose` завершает lifecycle систем и освобождает принадлежащие миру данные.

`dt = 0.5` при скорости 6 меняет координату на 3. ForgeECS не задаёт единицу времени; приложение обычно передаёт секунды и последовательно использует ту же единицу во всех системах.

## Как расширить пример

Для обращения к `entity.gid` и компонентам вместе замените проход на `forEachStableEntityComponents`. Для спавна или удаления по результату обнаружения сначала отправьте событие, затем обработайте его в другой системе. Для ручного `for...of` переходите к [итераторам query](08-queries.ru.md#итераторы).

---

[← Установка и запуск](02-installation.ru.md) · [Оглавление](README.ru.md) · [Descriptors и типизация →](04-descriptors-and-types.ru.md)
