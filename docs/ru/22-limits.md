# Архитектура и ограничения

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Полное руководство](index.md) · API **0.4.0**

Библиотека использует уникальные runtime descriptors и обычные экземпляры World. Типы данных выводятся из descriptors.

Object-компоненты хранятся как индексированные JS-объекты; numeric-компоненты — как TypedArray-колонки с checked object views. Presence masks и prepared query bindings переиспользуются. Обычные проходы допускают структурные изменения с live recheck, stable-проходы запрещают их на время callback. Итераторы используют ленивый snapshot и проверяют кандидатов перед yield, но не удерживают guard между next.

JSON snapshots требуют явных stableId и codec для сложных значений; данные восстанавливаются в заранее зарегистрированные схемы. Сериализация не является общим клонированием произвольных объектов и не включает пользовательские сервисы автоматически.

Не реализованы clusters/streaming, parallel workers/jobs, component Added/Changed/Mut tracking, Enable/Disable, weighted/pattern graph queries, deep subgraph clone, partial snapshots, автоматические schema migrations, editor inspector и интеграция с конкретным рендерером или физикой. Подробные контракты и ограничения собраны в [архитектурной справке](ARCHITECTURE.md).

## Границы гарантий

| Граница         | Что гарантируется                                        | Что остаётся приложению                                                         |
| --------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Типы данных     | Descriptor связан с set/ref/query/event/state            | Не обходить типы через any или произвольные casts                               |
| Entity lifetime | Stale handles не становятся новой entity при recycle     | Передавать gid для долгоживущей ссылки и проверять resolve                      |
| Stable callback | Structural calls запрещены на время синхронного callback | Не сохранять borrowed refs/columns для использования после await                |
| Обычный проход  | Starting candidates и live recheck                       | Не считать старый ref действительным после set/delete/destroy                   |
| События         | Независимые cursors и границы batch                      | Не менять общий payload так, чтобы другие receivers получили неожиданные данные |
| Сохранение      | Проверка схем и восстановление по stableId               | Версионирование данных, проверка внешнего формата, файловые слоты и миграции    |

## Что делать вместо отсутствующего механизма

Для параллельной обработки можно проектировать независимые миры и обмен данными на уровне host; ForgeECS не предоставляет общий thread-safe mutable World. Для streaming и разных уровней детализации начните с явных batches, событий и ресурсов приложения. Для renderer/physics handles задайте свои ownership hooks и соблюдайте safe points.

Не эмулируйте отсутствующую возможность доступом к низкоуровневым методам World по числовому id: это обходит удобный lifetime-контракт Entity и не добавляет нужной семантики автоматически.

---

[← Рецепты](21-recipes.md) · [Оглавление](index.md) · [Справочник экспортов →](23-api-reference.md)
