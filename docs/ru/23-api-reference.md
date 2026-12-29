# Справочник экспортов

[Полное руководство](index.md) · API **0.5.0**

Используйте эту страницу как справочник, когда уже знаете нужный descriptor, фильтр, систему или объект мира и хотите найти его публичный export. За поведением и примерами применения переходите в связанные главы, а не воспринимайте список экспортов как tutorial.

| Модуль        | Основные экспорты                                                                                                                                                                                                                                                                                                                |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| descriptors   | component, multiComponent, tag, relation, event, resource; EntityGID, DescriptorOptions, DescriptorBase, DescriptorKind, ValueOptions, ValueDef, ComponentDef, MultiDef, TagDef, RelationDef, EventDef, ResourceDef, RelationOptions, Codec, CodecContext                                                                        |
| world         | createWorld, World, Entity, Query, TypeRegistry, flatCodec, EntityIds, QueryEntityIds; также реэкспорт query-filters                                                                                                                                                                                                             |
| query-filters | all, none, any, and, or, not, relatedTo, relatedFrom, reachableTo, reachableFrom, withTarget, withSource; EntityTypeDef, ComponentToken, ComponentData, ComponentEntries, EntityRef, EntityPredicate, GraphSearchOptions, TraverseOptions, PresenceFilter, LogicalFilter, NotFilter, RelationFilter, NeighborFilter, QueryFilter |
| numeric       | numericComponent, NumericSlots, F32, F64, I32, U32; NumericKind, NumericField, NumericSchema, NumericRecord, NumericArray, NumericColumns, NumericDef, ColumnIndex, QueryNumericArray, QueryNumericColumns                                                                                                                       |
| multi         | MultiValue                                                                                                                                                                                                                                                                                                                       |
| events        | EventBus, EventReceiver, EventRecord                                                                                                                                                                                                                                                                                             |
| features      | createSystem, createFeature, createCallOnceSystem, createEventSystem, FeatureDef, FeatureDefinition, FeatureRegistry, SystemRegistry; System, SystemInput, SystemFunction, SystemDefinition, SystemFactory, CallOnceSystem, EventSystem, EventHandler                                                                            |
| state         | state; DetailedChangeBatch, StateAccess, StateChanged, StateContext, StateDef, StateHandle, StateHost, StateOptions, DefaultStateSections                                                                                                                                                                                        |

Registry-конструкторы экспортируются, но штатные instances уже доступны как `ecs.types`, `ecs.systems`, `ecs.features`, `ecs.state`, `ecs.events`. Не создавайте вторые registry для того же World без собственного интеграционного сценария.

## Объекты, с которыми работает приложение

| Объект                   | Как получить                                | Куда перейти за контрактом                                  |
| ------------------------ | ------------------------------------------- | ----------------------------------------------------------- |
| World                    | createWorld                                 | [Мир и entities](05-world-and-entities.md)                  |
| Entity                   | ecs.newEntity / ecs.resolve / query         | [Мир и entities](05-world-and-entities.md)                  |
| Query                    | ecs.query                                   | [Фильтры и обходы](08-queries.md)                           |
| TypeRegistry             | ecs.types                                   | [Descriptors](04-descriptors-and-types.md)                  |
| SystemRegistry           | ecs.systems                                 | [Системы](14-systems.md)                                    |
| FeatureRegistry          | ecs.features                                | [Features](15-features.md)                                  |
| EventBus / EventReceiver | ecs.events / ecs.registerEventReceiver      | [События](13-events.md)                                     |
| StateHandle              | ecs.state / типизированный state descriptor | [State](16-state.md)                                        |
| MultiValue               | entity.multi                                | [Компоненты с несколькими записями](10-multi-components.md) |

Основная точка импорта — `forge-ecs`. Импорт внутренних файлов из src связывает приложение с расположением реализации и не заменяет публичный entry point пакета.

## Где проверить точную реализацию

- [world.ts](https://github.com/VitProg/forge-ecs/blob/main/src/world.ts) — World, Entity, Query, batches и snapshot orchestration.
- [query-filters.ts](https://github.com/VitProg/forge-ecs/blob/main/src/query-filters.ts) — descriptors условий и типы graph options.
- [descriptors.ts](https://github.com/VitProg/forge-ecs/blob/main/src/descriptors.ts) — data tokens и codec interfaces.
- [features.ts](https://github.com/VitProg/forge-ecs/blob/main/src/features.ts) — factories систем, стадии и bootstrap passes.
- [events.ts](https://github.com/VitProg/forge-ecs/blob/main/src/events.ts) — receivers и границы чтения.
- [state.ts](https://github.com/VitProg/forge-ecs/blob/main/src/state.ts) — dirty masks, detached batches и restore.
- [numeric.ts](https://github.com/VitProg/forge-ecs/blob/main/src/numeric.ts) — схемы и физические колонки.
- [multi.ts](https://github.com/VitProg/forge-ecs/blob/main/src/multi.ts) — повторяемые записи и cleanup.

У World видны также служебные методы низкого уровня — registerValue/registerSimple, has/ref/setTag/delete по id, runQuery/runColumns, makeGid/assertEntity и structuralVersion. Они используются фасадом Entity/Query и не являются альтернативным безопасным пользовательским API. Работайте через Entity и Query: голый id не несёт lifetime/ownership. Наличие export не превращает внутренний helper в рекомендуемый игровой контракт.

К служебным helpers также относятся MultiValue.addPrepared и World checkBatch/testPredicate/selectQuery/applyQuery. Они нужны внутренней реализации и не заменяют публичные add, where, terminals и batch-фасады.

Для аудита точных сигнатур используйте исходники `src/*.ts` и сгенерированные `dist/src/*.d.ts`. Проверки типов находятся в `test/*.types.ts`, исполняемые contracts — в `test/*.test.mjs`. Примеры проекта: [movement](https://github.com/VitProg/forge-ecs/blob/main/examples/movement.ts), [state-events](https://github.com/VitProg/forge-ecs/blob/main/examples/state-events.ts), [destruction mock](https://github.com/VitProg/forge-ecs/blob/main/examples/destruction.ts).

---

[← Архитектура и ограничения](22-limits.md) · [Оглавление](index.md) · [Бенчмарки и выбор API →](24-benchmarks.md)
