# Полная документация ForgeECS

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

Самостоятельная типизированная ECS для TypeScript. Версия API **0.4.0**. Здесь находится основной текст документации: отдельный Markdown-файл на каждую тему, примеры, контракты и ограничения.

## С чего начать

Для первого знакомства пройдите [основные понятия](01-concepts.md), [установку](02-installation.md) и [работающий пример](03-quick-start.md). Для игровой feature затем прочитайте [компоненты](06-components.md), [запросы](08-queries.md), [системы](14-systems.md) и [features](15-features.md).

Если нужен доступ к entity вместе с данными, начните с forEachEntityComponents/forEachStableEntityComponents в разделе запросов. Если нужен for...of — используйте query напрямую, iterate или iterateComponents.

## Дополнительные справки

| Документ                                     | Назначение                                                   |
| -------------------------------------------- | ------------------------------------------------------------ |
| [Быстрые запросы](FAST-QUERIES.md)           | Callback и iterator API, прямые колонки и время жизни данных |
| [Архитектура и ограничения](ARCHITECTURE.md) | Модель данных, контракты и границы текущей реализации        |

## Разделы

| Раздел                                                            | Что объясняет                                                                  |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [1. Основные понятия](01-concepts.md)                             | Основные сущности библиотеки и выбор места для данных                          |
| [2. Установка и запуск](02-installation.md)                       | Подключение пакета и настройка TypeScript приложения                           |
| [3. Первый работающий пример](03-quick-start.md)                  | Полный пример движения от регистрации до dispose                               |
| [4. Descriptors и типизация](04-descriptors-and-types.md)         | Identity descriptors, вывод типов и границы проверок TS                        |
| [5. Мир и время жизни сущностей](05-world-and-entities.md)        | Миры, EntityGID, время жизни и переиспользование ID                            |
| [6. Обычные компоненты](06-components.md)                         | Доступ, lifecycle hooks, batches, clone и copy                                 |
| [7. Числовые компоненты](07-numeric-components.md)                | F32/F64/I32/U32, record views и прямые колонки                                 |
| [8. Запросы и все режимы обхода](08-queries.md)                   | Фильтры, callback APIs, for...of и правила мутаций                             |
| [9. Tags](09-tags.md)                                             | Наличие признаков без пользовательского payload                                |
| [10. Multi-компоненты](10-multi-components.md)                    | Повторяемые записи, active length и освобождение                               |
| [11. Связи](11-relations-and-graphs.md)                           | Relations, graph filters, BFS, пути и cleanup целей                            |
| [12. Ресурсы и зависимости](12-resources.md)                      | Общие сервисы мира, владение и borrowed aliases                                |
| [13. События](13-events.md)                                       | Независимые receivers, чтение batch и обработка ошибок                         |
| [14. Системы и стадии](14-systems.md)                             | Стадии, typed factories, порядок, rate limit и lifecycle                       |
| [15. features и bootstrap](15-features.md)                        | Регистрация фич по общим bootstrap passes                                      |
| [16. Состояние](16-state.md)                                      | Typed state, setters, dirty masks и changedEvent                               |
| [17. Адресные изменения state](17-detailed-state.md)              | Подробные изменения коллекций и detached batches                               |
| [18. Сохранение и загрузка](18-snapshots.md)                      | stableId, codecs, identity и последовательность load                           |
| [19. Ошибки, владение и освобождение](19-errors-and-ownership.md) | Владение ресурсами, safe points и восстановление после ошибки                  |
| [20. Хранилища и память](20-storage-and-performance.md)           | Хранилища, prepared bindings и выбор способа обхода                            |
| [21. Рецепты](21-recipes.md)                                      | Detect → event → Apply, host-loop и точки интеграции                           |
| [22. Архитектура и ограничения](22-limits.md)                     | Границы текущей реализации и отсутствующие возможности                         |
| [23. Справочник экспортов](23-api-reference.md)                   | Экспорты пакета и расположение исходников                                      |
| [24. Бенчмарки и выбор API](24-benchmarks.md)                     | Node.js, Chromium, сравнение с C#, все способы обхода, методика и рекомендации |

## Авторство и вдохновение

ForgeECS самостоятельно реализован на TypeScript. На архитектуру и организацию документации повлиял [StaticECS для C#](https://github.com/Felid-Force-Studios/StaticEcs). ForgeECS — отдельный проект, не являющийся портом StaticECS и не содержащий его код.
