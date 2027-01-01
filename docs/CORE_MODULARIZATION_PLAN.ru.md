# Следующий этап: модульность ForgeECS Core

## Статус и порядок

Декомпозиция City, её интеграция и актуализация документации завершены. Модульная переработка Core на ветке `codex/core-modules` завершена и прошла итоговую проверку на `abd9e0a`. Ветка пока не влита в main. Опубликованная версия пакета остаётся **0.5.3**, новый релиз не опубликован.

Этот файл служит внутренним инженерным журналом этапов, а не пользовательским API-справочником. Он остаётся в репозитории и не добавляется в навигацию сайта.

### Текущий статус модулей

| Область                                     | Состояние                                                                                                                             | Граница в исходниках                                                                        |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Entity и Query                              | Завершено на проверенной контрольной точке                                                                                            | `entity.ts`, `query.ts`, `query-types.ts`                                                   |
| Регистрация и операции хранилищ компонентов | Завершены и включены в итоговую контрольную точку                                                                                     | `internal/world-store-registry.ts`, `internal/component-store.ts`, `numeric.ts`, `multi.ts` |
| Обход графа                                 | Выделен                                                                                                                               | `internal/graph-traversal.ts`                                                               |
| Query cache и компиляция фильтров           | Выделены                                                                                                                              | `internal/query-cache.ts`, `internal/query-filter-compiler.ts`                              |
| Features и системы                          | Фасады и registry/factory разделены                                                                                                   | `features.ts`, `features/`, `systems/`                                                      |
| State                                       | Фасад, типы, factory, handle, registry, sections и codec разделены                                                                    | `state.ts`, `state/`                                                                        |
| Relations и graph traversal                 | Обратный индекс и обход графа выделены; `d0de320` прошёл 43 теста                                                                     | `internal/relation-index.ts`, `internal/graph-traversal.ts`                                 |
| Исполнение и выбор Query                    | Циклы исполнения, selection terminals и lazy iterators вынесены                                                                       | `internal/query-execution.ts`, `internal/query-selection.ts`                                |
| Resources                                   | Реестр и ownership ресурсов вынесены                                                                                                  | `internal/resources.ts`, `world.ts`                                                         |
| Entity copy/clone                           | Copy и clone flows вынесены                                                                                                           | `internal/entity-copy.ts`                                                                   |
| Snapshot                                    | Подготовка, запись, validation, serialization и restore loops выделены; World сохраняет safe-point, epoch, commit/cleanup координацию | `internal/snapshot/`, `world.ts`                                                            |
| World coordinator                           | Координация guards, entity lifecycle, subsystem wiring и commit/cleanup остаётся в `world.ts`; вынесение подсистем завершено          | `world.ts`, `world-internal.ts`, `world-types.ts`                                           |

Итоговая контрольная точка `abd9e0a` прошла build, public type checks, consumer typecheck и 161/161 обычных runtime-тестов после последнего fix cycle. benchdoraku явно исключён. На этой точке World сохраняет координацию guards, entity lifecycle, subsystem wiring и snapshot commit/cleanup, а relation target deletion policy вынесена. Модульная переработка Core в текущем scope завершена. Отдельная интеграция в main ещё не выполнена, опубликованная версия остаётся 0.5.3. Улучшение производительности только за счёт перемещения кода не заявляется.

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
3. **Выполнено на проверенной контрольной точке.** Store registry, component operations и copy/clone flows вынесены. Numeric/Multi integration прошла итоговую контрольную точку.
4. **Выполнено на проверенных срезах.** Graph traversal и обратный индекс relations выделены; `d0de320` прошёл 43 теста.
5. **Выполнено на проверенной контрольной точке.** Query cache, filter compiler, execution loops, selection terminals и lazy iterators вынесены. Сохранение hot-path и guard semantics покрыто текущей проверенной runtime suite.
6. **Выполнено на итоговой контрольной точке.** Snapshot preparation, schema, validation, serialization, write и restore loops вынесены. World сохраняет safe point, reset, epoch, commit/cleanup и lifecycle hooks.
7. **Выполнено на итоговой контрольной точке.** World сохраняет координацию guards, entity lifecycle и wiring подсистем; перенос этих обязанностей не требуется для завершения текущего scope.
8. **Выполнено на проверенной контрольной точке.** State facade и внутренние модули выделены без намеренного изменения публичных setters/actions/dispatch.
9. **Выполнено на проверенной контрольной точке.** Feature registry и system factories/registry разделены.
10. **Отложено как необязательная работа.** Numeric schema/storage остаются в существующих модулях. Дополнительное разбиение не требуется для завершения Core и не предпринимается без подтверждённой пользы.
11. **Выполнено на итоговой контрольной точке.** Архитектурные страницы и README синхронизированы с проверенной структурой. Финальный аудит exports, зависимостей и повторных реализаций завершён; build, public/consumer type checks и обычная runtime suite прошли на `abd9e0a`.

## Работа агентами

- До четырёх агентов в пределах текущего разрешения пользователя; разделять владение файлами и внутренними контрактами.
- Один координатор редактирует исходный world.ts и wiring, остальные готовят независимые внутренние модули.
- После каждого законченного шага — небольшой commit и передача следующего независимого шага без ожидания нового сообщения пользователя.
- Не занимать время повторными полными проверками. Адресные проверки по контракту шага, итоговые build/type/consumer и необходимые runtime suites после объединения.

## Критерий завершения

- У внутренних модулей одна понятная область ответственности, World не содержит тела всех подсистем.
- Нет утраты функциональности, циклических runtime-зависимостей, новых публичных служебных экспортов и устаревших дубликатов.
- Для затронутого Core scope прошли проверки сущностей/GID, queries/structural guards/numeric columns, relations/graphs, copy/clone, events/state, features/lifecycle и save/load/reset/dispose. DevTools auto-discovery остаётся отдельной задачей в `plans/FOLLOW_UP_TASKS.ru.md` и не входит в завершённый Core refactor.
- Публичные TypeScript consumer-контракты сохранены.
- Документация описывает итоговую структуру и реальные ограничения; планы и отчёты согласованы с кодом.
- Проверенный source scope завершён на ветке `codex/core-modules` в `abd9e0a`, но ветка ещё не влита в main. Выпуск не создан; опубликованный пакет остаётся 0.5.3. Саму внутреннюю перестановку файлов не считать основанием для отдельного npm-релиза.
