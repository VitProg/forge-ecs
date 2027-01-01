# ForgeECS

[История изменений](CHANGELOG.ru.md)

Типизированная ECS-библиотека для TypeScript. ECS помогает строить игры и симуляции как миры сущностей, где компоненты хранят данные, а системы обновляют сущности, подходящие под запрос. Такой подход полезен в играх с множеством взаимодействующих объектов, симуляциях и других приложениях, которым важно разделять данные и поведение.

ForgeECS предоставляет миры, сущности, компоненты, запросы, системы, features, events, state и relations. Библиотека отвечает за логику приложения, а внешний host — за отрисовку и основной цикл. Например, в игре на PixiJS можно хранить позицию и скорость в ForgeECS, обновлять их системой, а затем передавать новые позиции PixiJS-спрайтам из собственного цикла приложения. Готового PixiJS-адаптера в ForgeECS нет.

**API 0.5.3** · ESM · TypeScript declarations

[English](README.md) · **Русский** · [Español](README.es.md)

- [Оглавление документации](docs/ru/index.md)
- [Быстрый старт](docs/ru/03-quick-start.md)
- [Запросы](docs/ru/08-queries.md)
- [Архитектура](docs/ru/ARCHITECTURE.md)
- [Ограничения](docs/ru/22-limits.md)
- [Бенчмарки](docs/ru/24-benchmarks.md)
- [Каталог примеров](docs/ru/examples.md)
- [Плагин ESLint](docs/ru/eslint.md)

Модульная переработка Core на этой ветке завершена на контрольной точке `abd9e0a`. Исполнение и выбор Query, операции component store, copy/clone сущностей, resources и подготовка/запись/восстановление snapshot получили отдельные границы. World сохраняет guards, entity lifecycle и координацию подсистем. Публичной точкой входа остаётся `src/index.ts`. Ветка ещё не влита в main, опубликованная версия пакета остаётся 0.5.3. Подробности приведены в [руководстве по архитектуре](docs/ru/ARCHITECTURE.md).

## Возможности

- Независимые миры и entity handles с проверкой lifetime
- Объектные компоненты и числовые TypedArray-колонки (`F32`, `F64`, `I32`, `U32`)
- Типизированные фильтры запросов, callback-проходы, stable guards и `for...of`
- Проходы с entity и готовыми компонентами без повторных чтений
- Tags, Multi-компоненты, relations, graph-запросы и breadth-first search
- Lifecycle систем, стадии и bootstrap features
- Независимые event receivers, typed state и dirty notifications
- Batch, clone, copy и JSON snapshots с явными schema ID и codecs

## Descriptors и runtime-контекст

`createFeature({...})` группирует hooks настройки мира без feature-классов. `createSystem({...})` может создавать типизированный per-registration контекст для кешей query и runtime-данных. `state({...})` описывает plain data и типизированные actions, при необходимости с отдельным runtime-контекстом. State descriptor требует непустой `stableId` для сопоставления сохранённых данных между версиями.

## Пакеты

- `@forge-ecs/core` содержит типизированную ECS-библиотеку и декларации.
- `@forge-ecs/eslint-plugin` предоставляет правила ESLint для ForgeECS.
- `@forge-ecs/examples` запускает исполняемые примеры.
- [ForgeECS DevTools](docs/ru/devtools.md) — панель Chrome и дополнительный development-адаптер с бесплатной установкой из GitHub Releases.
- [`@forge-ecs/utility-ai`](packages/utility-ai/README.ru.md) добавляет типизированный выбор действий на основе Utility AI.
- [`@forge-ecs/spatial`](packages/spatial/README.ru.md) предоставляет 2D-поиск ближайших точечных сущностей.
- [`@forge-ecs/ik`](packages/ik/README.ru.md) предоставляет независимый 2D FABRIK solver с ограничениями суставов.

Следующие пакеты подготовлены в репозитории в версии 0.1.0 и ещё не опубликованы.

- [`@forge-ecs/goap`](packages/goap/README.ru.md) — Планирование действий по целям.
- [`@forge-ecs/grid`](packages/grid/README.ru.md) — Занятость клеток и запросы к сетке.
- [`@forge-ecs/inventory`](packages/inventory/README.ru.md) — Инвентарь и резервирование ресурсов.
- [`@forge-ecs/jobs`](packages/jobs/README.ru.md) — Очередь и назначение заказов.
- [`@forge-ecs/path-finding`](packages/path-finding/README.ru.md) — Поиск A* на взвешенном графе.

## Установка

Установите основной пакет:

```sh
pnpm add @forge-ecs/core
```

```sh
npm install @forge-ecs/core
```

Настройки среды выполнения и TypeScript описаны в [руководстве по установке](docs/ru/02-installation.md).

## Быстрый старт

```ts
import { all, component, createWorld } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Velocity = component(() => {
    return { x: 0, y: 0 };
});
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity);
ecs.systems.addUpdate((dt, world) => {
    world.query(all(Position, Velocity))
        .forEachStableEntityComponents((entity, p, v) => {
            p.x += v.x * dt;
            p.y += v.y * dt;
            console.log(entity.id, entity.gid);
        });
});
ecs.initialize();

ecs.newEntity()
    .ensure(Position)
    .set(Velocity, { x: 10, y: 2 });

ecs.update(0.5);
ecs.dispose();
```

Stable callback guard запрещает структурные изменения во время callback. Полный контракт описан в разделе [запросов и способов обхода](docs/ru/08-queries.md). Запустить расширенный [набор примеров](examples/README.ru.md) можно командой `pnpm examples`.

## Разработка

Команды разработки и правила участия собраны в [CONTRIBUTING.md](CONTRIBUTING.md). Реализация находится в `src`, самостоятельные примеры — в `examples`, каталог `dist` создаётся сборкой. [Полное руководство](docs/ru/index.md) состоит из 24 глав.

## Вдохновение и авторство

ForgeECS самостоятельно реализован на TypeScript. На архитектуру и организацию документации повлиял [StaticECS для C#](https://github.com/Felid-Force-Studios/StaticEcs). ForgeECS — отдельный проект, он не является портом StaticECS и не содержит его код.

Лицензия [MIT](LICENSE). Автор — [VitProg](https://github.com/VitProg).

## Измерения

[Бенчмарки и рекомендации по API](docs/ru/24-benchmarks.md) описывают методику и записанные результаты. Исторические замеры сохраняют исходное окружение и временные метки, их не следует считать новыми измерениями этого самостоятельного репозитория. Сравнение с C# опционально, его harness требует отдельно полученный и разрешённый исходник StaticECS 2.2.9. Обычные проверки пакета не требуют .NET или Unity.
