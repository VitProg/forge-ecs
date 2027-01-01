# Архитектура, ограничения и расширения ForgeECS

Актуально для API **0.5.3**, 2027-01-01. На формирование архитектуры повлияли идеи StaticECS.

## Внутренняя структура модулей

Опубликованный API остаётся на версии **0.5.3**. Модульная переработка Core в репозитории является внутренним рефакторингом и пока не выпущена как новая версия пакета. Публичные экспорты по-прежнему проходят через `src/index.ts`.

- Entity и Query разделены на `src/entity.ts`, `src/query.ts` и `src/query-types.ts`.
- `src/world.ts` остаётся координатором World. Общие внутренние контракты вынесены в `src/world-internal.ts` и `src/world-types.ts`.
- Регистрация и операции хранилищ компонентов разделены между `src/internal/world-store-registry.ts` и `src/internal/component-store.ts`. Numeric- и Multi-хранилища остаются в `src/numeric.ts` и `src/multi.ts`.
- Обход графа, индексация и операции relations, расчёт query cache и компиляция фильтров размещены во внутренних модулях `src/internal/`.
- `src/features.ts` — публичный фасад над `src/features/feature-registry.ts`, а также фабриками и реестрами из `src/systems/`.
- `src/state.ts` — публичный фасад над модулями типов, фабрики, handle, registry, sections и codec в `src/state/`.
- Циклы исполнения entity/component Query, выбор результатов, terminal-операции и lazy iterators вынесены в `src/internal/query-execution.ts` и `src/internal/query-selection.ts`.
- Регистрация и ownership ресурсов размещены в `src/internal/resources.ts`.
- Потоки copy и clone сущностей находятся в `src/internal/entity-copy.ts`.
- Подготовка, запись, проверка заголовка, сериализация, flat codecs и циклы восстановления snapshot находятся в `src/internal/snapshot/`. World координирует safe point и lifecycle вокруг reset, публикации epoch, установки и cleanup.

На контрольной точке `abd9e0a` прошли build, проверки публичных типов, consumer typecheck и 161/161 обычных runtime-тестов. Benchmark benchdoraku остался явно исключён. Ранее `182020c` прошёл 108 целевых тестов, `d0de320` — 43 теста relation index, а `a931738` — 48 тестов World/state/audit вместе с typecheck, consumer typecheck и build. Исполнение и выбор Query, component-store, copy/clone, resources, snapshot preparation/write/restore и политика удаления target relation получили отдельные границы. Модульная переработка Core на этой ветке завершена. World сохраняет guards, entity lifecycle, wiring подсистем и snapshot commit/cleanup. Ветка ещё не влита в main, опубликованная версия остаётся 0.5.3. Улучшение производительности только за счёт переноса кода не заявляется.

## Основные контракты

### Типизированные descriptors

`component`, `multiComponent`, `numericComponent`, `tag`, `event`, `resource`, `relation`
и `state` создают уникальные descriptors. Имя переменной не является ключом поиска.
Runtime lookup использует сам descriptor, а `stableId` задаёт идентификатор сохраняемой
схемы. Объявляйте descriptors один раз и переиспользуйте во всех системах.

```ts
import { all, component, createWorld, none, tag } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Velocity = component(() => {
    return { x: 0, y: 0 };
});
const Dead = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity)
    .tag(Dead);
ecs.initialize();

const entity = ecs.newEntity();

entity.set(Position, { x: 1, y: 2 });
entity.set(Velocity, { x: 3, y: 4 });

ecs.query(all(Position, Velocity), none(Dead))
    .forEachComponents((p, v) => {
        p.x += v.x;
    });

ecs.dispose();
```

### World и Entity

`createWorld()` создаёт независимый контейнер. `Entity` — wrapper с проверяемым lifetime, а `entity.gid` — идентификатор
для передачи между системами и через границы времени жизни. Сущности одного мира не
принимаются другим миром.

### Query filters и проходы

Filters строятся фабриками `all`, `none`, `any`, `and`, `or`, `not`, `relatedTo`,
`relatedFrom`, `reachableTo`, `reachableFrom`, `withTarget` и `withSource`.

Обычные `forEach` и `forEachComponents` используют snapshot кандидатов. До callback
перепроверяются существование сущности и соответствие фильтрам. Новые сущности не
добавляются к текущему проходу. `forEachStable` и `forEachStableComponents` синхронно
защищают структурный состав на время callback-прохода. `forEachColumns` передаёт
matching IDs и TypedArray-колонки числовых компонентов.

`forEachEntityComponents((entity, position, velocity) => {})` передаёт entity и
компоненты отдельными аргументами. Стабильный вариант называется
`forEachStableEntityComponents`.

`query.iterate()` и `[Symbol.iterator]()` выдают `Entity`. `query.iterateComponents()`
выдаёт отдельный readonly tuple `[Entity, ...mandatory component values]` на сущность.
Итератор лениво фиксирует snapshot при первом `next()`. Перед yield перепроверяются
состав и `where`, компоненты читаются заново. Structural guard между yield не ставится.
`reset` и `load` инвалидируют начатую итерацию, после `dispose` следующий `next()`
завершается ошибкой. Ранний выход из `for...of` не оставляет guard. Для итератора
создаются объекты итерации и tuple, отдельной оценки производительности нет.

### Storage и lifetime

Обычный `component` хранит JS record. `numericComponent({ x: F32 })` задаёт явный
layout на `Float32Array`, `F64`, `I32` или `U32`. API сущности остаётся typed, а
`forEachColumns` предназначен для плотных числовых циклов. TypedArray сохраняют обычное
поведение округления и переполнения. `ref` для numeric data может создавать accessor
view, поэтому его не следует считать эквивалентом прямого доступа к колонкам.

`read` даёт поверхностный `Readonly<T>` на этапе компиляции. Это не глубокая
неизменяемость вложенных значений. Сохранённые refs не следует использовать после
удаления компонента или сущности. Для копирования вложенных данных задайте `clone`.
`onAdd` и `onDelete` управляют lifecycle принадлежащих компоненту runtime-ресурсов.

### Системы, features и state

`createSystem` проверяет stateless callback, lifecycle-объект или описание контекста для каждой регистрации. Registry создаёт отдельный runner для каждого подключения. `createCallOnceSystem` и `createEventSystem` описывают одноразовую работу и event handlers. Регистрация систем выполняется отдельно через `ecs.systems`.

`createFeature` возвращает setup descriptor с identity объекта и необязательными hooks `registerTypes`, `registerState`, `registerServices`, `registerSystems`. Каждый проход выполняется для всех features перед созданием контекстов систем. `state({...})` создаёт типизированный descriptor данных, actions и необязательного runtime-контекста для мира. Его handle предоставляет `read`, типизированные setters, `actions`, `changedEvent` и `resource`. Payload event хранится в `.value`, а state-change event содержит `.state` и `.dirty`.

Lifecycle-объекты используют методы `init`, `update`, `destroy` и
`handle`. Мир работает синхронно и не является потокобезопасным для конкурентных
структурных изменений.

### events и relations

Event receivers имеют независимые cursors. `forEach` receiver фиксирует верхнюю границу
чтения. Payload разделяется между получателями, если descriptor не задаёт `clone`.
Relation поддерживает прямые и обратные связи, политики удаления target и поиск
достижимости. Графовые обходы обрабатывают циклы, но не предоставляют общий язык
произвольных графовых шаблонов или weighted paths.

### save и load

Снимки имеют JSON schema версии 1. Для плоских записей подходит `flatCodec`; для
вложенных значений и внешних данных требуется пользовательский codec с проверкой
`unknown`. Сохраняются только зарегистрированные схемы компонентов, tags, Multi,
relations, state и owned resources. events, systems и внешние графические или
физические handles не входят в снимок.

save, load, reset и dispose вызываются в safe point вне query, lifecycle callbacks,
считывания events и dispatch state. Валидация входных данных происходит до очистки
старых сущностей. Ошибка lifecycle во время применения не обеспечивает полного
rollback старого мира.

## Расширения API

- Подготовленный query cache повторно использует matching snapshot до структурной
  мутации. `where` вычисляется на каждом проходе по актуальным данным.
- Логические filters, terminal query методы, batch-операции сущностей, clone/copy,
  relation filters и BFS доступны через typed API.
- Numeric storage и column callbacks дают отдельный путь для числовых kernel loops.
- Strict TypeScript declarations и самостоятельные headless-примеры позволяют
  проверять contracts без зависимостей от внешнего host.

## Ограничения

| Область           | Текущий контракт                                                              |
| ----------------- | ----------------------------------------------------------------------------- |
| Потоки и jobs     | World синхронный, конкурентные мутации не поддерживаются                      |
| Tracking          | Нет автоматического Added/Changed/Mut tracking компонентов                    |
| Enable/disable    | Нет отдельного механизма включения и отключения сущностей или компонентов     |
| Entity partitions | Нет clusters, chunks и streaming worlds                                       |
| Storage           | JavaScript GC, object/view allocations и typed-array storage имеют свои costs |
| Граф              | Нет weighted paths и произвольных graph patterns                              |
| Persistence       | Нет schema migrations, streaming save или полной транзакции load              |
| Host-интеграции   | Рендер, физика, UI и файловые слоты остаются на стороне приложения            |

## Производительность и проверка

Текущие результаты, сравнения и рекомендации собраны в единственном [разделе бенчмарков](24-benchmarks.md). Они относятся к указанным версиям и workloads, а не к frame time произвольного приложения.

Исполняемые примеры и сигнатуры описаны в [полном руководстве](index.md).
