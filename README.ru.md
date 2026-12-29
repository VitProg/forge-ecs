# ForgeECS

Типизированная ECS-библиотека для TypeScript. ECS помогает строить игры и симуляции как миры сущностей, где компоненты хранят данные, а системы обновляют сущности, подходящие под запрос. Такой подход полезен в играх с множеством взаимодействующих объектов, симуляциях и других приложениях, которым важно разделять данные и поведение.

ForgeECS предоставляет миры, сущности, компоненты, запросы, системы, features, events, state и relations. Библиотека отвечает за логику приложения, а внешний host — за отрисовку и основной цикл. Например, в игре на PixiJS можно хранить позицию и скорость в ForgeECS, обновлять их системой, а затем передавать новые позиции PixiJS-спрайтам из собственного цикла приложения. Готового PixiJS-адаптера в ForgeECS нет.

**API 0.4.0** · ESM · TypeScript declarations

[English README](README.md) · [Полная документация](docs/full-docs/README.ru.md) · [Быстрые запросы](docs/FAST-QUERIES.ru.md) · [Архитектура и ограничения](docs/ARCHITECTURE.ru.md)

## Возможности

- Независимые миры и entity handles с проверкой lifetime
- Объектные компоненты и числовые TypedArray-колонки (`F32`, `F64`, `I32`, `U32`)
- Типизированные фильтры запросов, callback-проходы, stable guards и `for...of`
- Проходы с entity и готовыми компонентами без повторных чтений
- Tags, Multi-компоненты, relations, graph-запросы и breadth-first search
- Lifecycle систем, стадии и bootstrap features
- Независимые event receivers, typed state и dirty notifications
- Batch, clone, copy и JSON snapshots с явными schema ID и codecs

## Установка

После первой публикации в npm пакет будет устанавливаться под именем `forge-ecs`:

```sh
pnpm add forge-ecs
```

```sh
npm install forge-ecs
```

Если пакет ещё не доступен в npm, клонируйте этот репозиторий и используйте локальный checkout. Подробности приведены в [руководстве по установке](docs/full-docs/02-installation.ru.md).

## Быстрый старт

```ts
import { all, component, createWorld } from 'forge-ecs';

const position = component(() => {
    return { x: 0, y: 0 };
});
const velocity = component(() => {
    return { x: 0, y: 0 };
});
const ecs = createWorld();

ecs.types.component(position)
    .component(velocity);
ecs.systems.addUpdate((dt, world) => {
    world.query(all(position, velocity))
        .forEachStableEntityComponents((entity, p, v) => {
            p.x += v.x * dt;
            p.y += v.y * dt;
            console.log(entity.id, entity.gid);
        });
});
ecs.initialize();

ecs.newEntity()
    .ensure(position)
    .set(velocity, { x: 10, y: 2 });

ecs.update(0.5);
ecs.dispose();
```

Stable callback guard запрещает структурные изменения во время callback. Полный контракт описан в разделе [запросов и способов обхода](docs/full-docs/08-queries.ru.md).

## Разработка

Команды разработки и правила участия собраны в [CONTRIBUTING.md](CONTRIBUTING.md). Реализация находится в `src`, самостоятельные примеры — в `examples`, каталог `dist` создаётся сборкой. [Полное руководство](docs/full-docs/README.ru.md) состоит из 24 глав.

## Вдохновение и авторство

ForgeECS самостоятельно реализован на TypeScript. На архитектуру и организацию документации повлиял [StaticECS для C#](https://github.com/Felid-Force-Studios/StaticEcs). ForgeECS — отдельный проект, он не является портом StaticECS и не содержит его код.

Лицензия [MIT](LICENSE). Автор — [VitProg](https://github.com/VitProg).

## Измерения

[Бенчмарки и рекомендации по API](docs/full-docs/24-benchmarks.ru.md) описывают методику и записанные результаты. Исторические замеры сохраняют исходное окружение и временные метки, их не следует считать новыми измерениями этого самостоятельного репозитория. Сравнение с C# опционально, его harness требует отдельно полученный и разрешённый исходник StaticECS 2.2.9. Обычные проверки пакета не требуют .NET или Unity.
