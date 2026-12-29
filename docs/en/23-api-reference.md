# Export reference

[Full guide](index.md) · API **0.4.0**

Use this page as a lookup when you know which kind of descriptor, query filter, system, or world object you need and want to find its public export. For behavior and usage guidance, follow the linked chapters rather than treating the export list as a tutorial.

| Module        | Main exports                                                                                                                                                                                                                                                                                                                     |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| descriptors   | component, multiComponent, tag, relation, event, resource; EntityGID, DescriptorOptions, DescriptorBase, DescriptorKind, ValueOptions, ValueDef, ComponentDef, MultiDef, TagDef, RelationDef, EventDef, ResourceDef, RelationOptions, Codec, CodecContext                                                                        |
| world         | createWorld, World, Entity, Query, TypeRegistry, flatCodec, EntityIds, QueryEntityIds; also re-exports query-filters                                                                                                                                                                                                             |
| query-filters | all, none, any, and, or, not, relatedTo, relatedFrom, reachableTo, reachableFrom, withTarget, withSource; EntityTypeDef, ComponentToken, ComponentData, ComponentEntries, EntityRef, EntityPredicate, GraphSearchOptions, TraverseOptions, PresenceFilter, LogicalFilter, NotFilter, RelationFilter, NeighborFilter, QueryFilter |
| numeric       | numericComponent, NumericSlots, F32, F64, I32, U32; NumericKind, NumericField, NumericSchema, NumericRecord, NumericArray, NumericColumns, NumericDef, ColumnIndex, QueryNumericArray, QueryNumericColumns                                                                                                                       |
| multi         | MultiValue                                                                                                                                                                                                                                                                                                                       |
| events        | EventBus, EventReceiver, EventRecord                                                                                                                                                                                                                                                                                             |
| features      | createSystem, createCallOnceSystem, createEventSystem, FeatureBase, FeatureRegistry, SystemRegistry; System, SystemInput, CallOnceSystem, EventSystem, EventHandler                                                                                                                                                              |
| state         | StateBase, state, CoreState; StateNode, StateDef, StateOptions, StateChanged, StateHost, DetailedChangeBatch                                                                                                                                                                                                                     |

Registry constructors are exported, but standard instances are already available as `ecs.types`, `ecs.systems`, `ecs.features`, `ecs.state`, and `ecs.events`. Do not create a second registry for the same World without a specific integration scenario.

## Objects used by the application

| Object                   | How to obtain                          | Contract reference                             |
| ------------------------ | -------------------------------------- | ---------------------------------------------- |
| World                    | createWorld                            | [World and entities](05-world-and-entities.md) |
| Entity                   | ecs.newEntity / ecs.resolve / query    | [World and entities](05-world-and-entities.md) |
| Query                    | ecs.query                              | [Filters and iteration](08-queries.md)         |
| TypeRegistry             | ecs.types                              | [Descriptors](04-descriptors-and-types.md)     |
| SystemRegistry           | ecs.systems                            | [Systems](14-systems.md)                       |
| FeatureRegistry          | ecs.features                           | [Features](15-features.md)                     |
| EventBus / EventReceiver | ecs.events / ecs.registerEventReceiver | [Events](13-events.md)                         |
| CoreState / StateBase    | ecs.state / user-defined state class   | [State](16-state.md)                           |
| MultiValue               | entity.multi                           | [Multi components](10-multi-components.md)     |

The main import entry point is `forge-ecs`. Importing internal files from `src` couples an application to the implementation layout and does not replace the package's public entry point.

## Where to inspect the exact implementation

- [world.ts](https://github.com/VitProg/forge-ecs/blob/main/src/world.ts) — World, Entity, Query, batches, and snapshot orchestration.
- [query-filters.ts](https://github.com/VitProg/forge-ecs/blob/main/src/query-filters.ts) — filter descriptors and graph option types.
- [descriptors.ts](https://github.com/VitProg/forge-ecs/blob/main/src/descriptors.ts) — data tokens and codec interfaces.
- [features.ts](https://github.com/VitProg/forge-ecs/blob/main/src/features.ts) — system factories, stages, and bootstrap passes.
- [events.ts](https://github.com/VitProg/forge-ecs/blob/main/src/events.ts) — receivers and read boundaries.
- [state.ts](https://github.com/VitProg/forge-ecs/blob/main/src/state.ts) — dirty masks, detached batches, and restore.
- [numeric.ts](https://github.com/VitProg/forge-ecs/blob/main/src/numeric.ts) — schemas and physical columns.
- [multi.ts](https://github.com/VitProg/forge-ecs/blob/main/src/multi.ts) — repeated records and cleanup.

World also exposes low-level utility methods such as `registerValue`/`registerSimple`, `has`/`ref`/`setTag`/`delete` by ID, `runQuery`/`runColumns`, `makeGid`/`assertEntity`, and `structuralVersion`. They are used by the Entity and Query facades and are not an alternative safe user API. Work through Entity and Query. A bare ID carries no lifetime or ownership. An export does not make an internal helper the recommended gameplay contract.

Internal helpers also include `MultiValue.addPrepared` and World's `checkBatch`/`testPredicate`/`selectQuery`/`applyQuery`. They support the implementation and do not replace the public `add`, `where`, terminals, and batch facades.

For exact signatures, inspect `src/*.ts` and generated `dist/src/*.d.ts`. Type checks are in `test/*.types.ts`, and executable contracts are in `test/*.test.mjs`. Project examples include [movement](https://github.com/VitProg/forge-ecs/blob/main/examples/movement.ts), [state-events](https://github.com/VitProg/forge-ecs/blob/main/examples/state-events.ts), and [destruction mock](https://github.com/VitProg/forge-ecs/blob/main/examples/destruction.ts).

---

[← Architecture and limits](22-limits.md) · [Contents](index.md) · [Benchmarks and API selection →](24-benchmarks.md)
