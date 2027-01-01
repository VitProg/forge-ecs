# Следующий этап: модульность ForgeECS Core

## Статус и порядок

Декомпозиция City, её интеграция и актуализация документации завершены. Модульная работа Core начата на ветке `codex/core-modules`. Опубликованная версия пакета остаётся **0.5.3**. Это внутренний рефакторинг, для него не объявлен новый релиз.

### Текущий статус модулей

| Область | Состояние | Граница в исходниках |
| --- | --- | --- |
| Entity и Query | Завершено на текущем проверенном этапе | `entity.ts`, `query.ts`, `query-types.ts` |
| Регистрация и хранение компонентов | Выделено | `internal/world-store-registry.ts`, существующие `numeric.ts` и `multi.ts` |
| Обход графа | Выделен | `internal/graph-traversal.ts` |
| Query cache и компиляция фильтров | Выделены | `internal/query-cache.ts`, `internal/query-filter-compiler.ts` |
| Features и системы | Фасады и registry/factory разделены | `features.ts`, `features/`, `systems/` |
| State | Фасад, типы, factory, handle, registry, sections и codec разделены | `state.ts`, `state/` |
| Relations и graph traversal | Обратный индекс и обход графа выделены; `d0de320` прошёл 43 теста | `internal/relation-index.ts`, `internal/graph-traversal.ts` |
| Исполнение Query | Циклы entity/component вынесены в `internal/query-execution.ts`; query iterators и связанные обязанности ещё остаются в World/query-слое | `internal/query-execution.ts`, `query.ts`, `world.ts` |
| Snapshot | Подготовка, header validation и сериализация выделены; `a931738` прошёл typecheck, consumer typecheck, build и 48 World/state/audit tests. `World.load` всё ещё отвечает за reset, reconstruction, installation и `onRestored` | `internal/snapshot/`, `world.ts` |
| World coordinator | Существенная координация runtime остаётся в `world.ts` | `world.ts`, `world-internal.ts`, `world-types.ts` |

Контрольная точка `cf78cef` прошла build, public type checks, consumer typecheck и 161/161 обычных runtime-тестов. benchdoraku был явно исключён из этого запуска. Более ранние результаты включают 108 целевых тестов на `182020c`, 43 теста relation index на `d0de320` и 48 World/state/audit тестов, typecheck, consumer typecheck и build на `a931738`. Остались storage, clone, lifecycle, resources, query iterators и часть snapshot installation в World. Core не считается завершённым.

## Основание

Read-only аудит origin/main 76402fc, @forge-ecs/core 0.5.3:

| Файл            | Строк | Основные ответственности                                                                                                     |
| --------------- | ----: | ---------------------------------------------------------------------------------------------------------------------------- |
| src/world.ts    |  3873 | World, Entity, Query, storage, relations, graph traversal, query compiler/cache/execution, snapshots, lifecycle, diagnostics |
| src/state.ts    |  1011 | Типы и фабрика state, handles, сериализация, registry и наблюдение dispatch                                                  |
| src/features.ts |   896 | Фабрики систем, исполнение/registry систем, регистрация фич                                                                  |
| src/numeric.ts  |   572 | Схема numeric-компонентов, проверки и TypedArray storage                                                                     |

Размеры относятся к указанному срезу, перед стартом сверить актуальный main и изменения параллельного владельца DevTools. Длина сама по себе не является дефектом: цель — отделить реальные обязанности.

## Границы

- Один существующий npm-пакет @forge-ecs/core. Новые пакеты ради разбиения не создавать.
- Сохранить публичные импорты через src/index.ts и фактическое поведение. Изменения API не смешивать с механическим переносом реализации.
- Не переносить монолит целиком в новый internal/runtime файл.
- Не добавлять stateful module singletons и обратные зависимости подсистем на публичный barrel.
- Сохранить порядок фаз, structural guards, GID/epoch semantics, cursor invalidation, resource ownership, события и обработку snapshot lifecycle.
- Учесть актуальные расширения каталога и наблюдения для DevTools. Их развитие принадлежит параллельному владельцу; его изменения не перезаписывать.
- Не обещать улучшение производительности только от перемещения функций.

## Порядок малых шагов

1. **Выполнено на проверенной контрольной точке.** Зафиксированы экспорты и внутренние контракты, прошли consumer/type checks.
2. **Выполнено.** Entity, Query и связанные типы вынесены из `world.ts`.
3. **Выделено.** Реестр хранения компонентов вынесен. Copy/clone и интеграцию Numeric/Multi сверить в итоговом аудите.
4. **Выполнено на проверенных срезах.** Graph traversal и обратный индекс relations выделены; `d0de320` прошёл 43 теста.
5. **Основные циклы выделены.** Query cache, filter compiler и entity/component execution loops вынесены. Query iterators и подтверждение hot-path/guard semantics остаются в остаточном списке World/query-слоя.
6. **Подготовка выделена, установка остаётся в работе.** Snapshot preparation, schema, header validation и сериализация вынесены. `World.load` всё ещё владеет reset, реконструкцией, установкой и `onRestored`.
7. **В работе.** World остаётся координатором, однако его внутренние runtime-обязанности ещё не полностью разделены.
8. **Выполнено на проверенной контрольной точке.** State facade и внутренние модули выделены без намеренного изменения публичных setters/actions/dispatch.
9. **Выполнено на проверенной контрольной точке.** Feature registry и system factories/registry разделены.
10. **Не начиналось.** Numeric schema/storage разделять только при подтверждённой пользе. Это не блокер основных шагов.
11. **В работе.** Архитектурные страницы и README обновляются по подтверждённой структуре. Финальный аудит exports, зависимостей, повторных реализаций и полный набор финальных проверок ещё впереди.

## Работа агентами

- До четырёх агентов в пределах текущего разрешения пользователя; разделять владение файлами и внутренними контрактами.
- Один координатор редактирует исходный world.ts и wiring, остальные готовят независимые внутренние модули.
- После каждого законченного шага — небольшой commit и передача следующего независимого шага без ожидания нового сообщения пользователя.
- Не занимать время повторными полными проверками. Адресные проверки по контракту шага, итоговые build/type/consumer и необходимые runtime suites после объединения.

## Критерий завершения

- У внутренних модулей одна понятная область ответственности, World не содержит тела всех подсистем.
- Нет утраты функциональности, циклических runtime-зависимостей, новых публичных служебных экспортов и устаревших дубликатов.
- Прошли проверки сущностей/GID, queries/structural guards/numeric columns, relations/graphs, copy/clone, events/state, features/lifecycle, save/load/reset/dispose и DevTools catalogs/observation в затронутом объёме.
- Публичные TypeScript consumer-контракты сохранены.
- Документация описывает итоговую структуру и реальные ограничения; планы и отчёты согласованы с кодом.
- Main и выпуск обновлять только после готового проверенного набора. Публикацию отдельного npm-релиза не считать автоматически необходимой только из-за внутренней перестановки файлов.
