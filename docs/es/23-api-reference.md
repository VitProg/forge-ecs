# Referencia de exports

[Guía completa](index.md) · API **0.5.0**

Usa esta página como referencia cuando ya sabes qué descriptor, filtro, sistema u objeto del mundo necesitas y quieres localizar su export público. Para conocer el comportamiento y los patrones de uso, consulta los capítulos enlazados en lugar de tratar la lista como un tutorial.

| Módulo          | Exports principales                                                                                                                                                                                                                                                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `descriptors`   | `component`, `multiComponent`, `tag`, `relation`, `event`, `resource`; `EntityGID`, `DescriptorOptions`, `DescriptorBase`, `DescriptorKind`, `ValueOptions`, `ValueDef`, `ComponentDef`, `MultiDef`, `TagDef`, `RelationDef`, `EventDef`, `ResourceDef`, `RelationOptions`, `Codec`, `CodecContext`                                                                                  |
| `world`         | `createWorld`, `World`, `Entity`, `Query`, `TypeRegistry`, `flatCodec`, `EntityIds`, `QueryEntityIds`; también reexporta `query-filters`                                                                                                                                                                                                                                             |
| `query-filters` | `all`, `none`, `any`, `and`, `or`, `not`, `relatedTo`, `relatedFrom`, `reachableTo`, `reachableFrom`, `withTarget`, `withSource`; `EntityTypeDef`, `ComponentToken`, `ComponentData`, `ComponentEntries`, `EntityRef`, `EntityPredicate`, `GraphSearchOptions`, `TraverseOptions`, `PresenceFilter`, `LogicalFilter`, `NotFilter`, `RelationFilter`, `NeighborFilter`, `QueryFilter` |
| `numeric`       | `numericComponent`, `NumericSlots`, `F32`, `F64`, `I32`, `U32`; `NumericKind`, `NumericField`, `NumericSchema`, `NumericRecord`, `NumericArray`, `NumericColumns`, `NumericDef`, `ColumnIndex`, `QueryNumericArray`, `QueryNumericColumns`                                                                                                                                           |
| `multi`         | `MultiValue`                                                                                                                                                                                                                                                                                                                                                                         |
| `events`        | `EventBus`, `EventReceiver`, `EventRecord`                                                                                                                                                                                                                                                                                                                                           |
| features        | createSystem, createFeature, createCallOnceSystem, createEventSystem, FeatureDef, FeatureDefinition, FeatureRegistry, SystemRegistry; System, SystemInput, SystemFunction, SystemDefinition, SystemFactory, CallOnceSystem, EventSystem, EventHandler                                                                                                                                |
| state           | state; DetailedChangeBatch, StateAccess, StateChanged, StateContext, StateDef, StateHandle, StateHost, StateOptions, DefaultStateSections                                                                                                                                                                                                                                            |

Los constructores de registry se exportan, pero las instancias habituales ya están disponibles como `ecs.types`, `ecs.systems`, `ecs.features`, `ecs.state` y `ecs.events`. No crees un segundo registry para el mismo World sin una necesidad propia de integración.

## Objetos que usa la aplicación

| Objeto                   | Cómo obtenerlo                             | Contrato                                                     |
| ------------------------ | ------------------------------------------ | ------------------------------------------------------------ |
| World                    | `createWorld`                              | [Mundo y entities](05-world-and-entities.md)                 |
| Entity                   | `ecs.newEntity` / `ecs.resolve` / query    | [Mundo y entities](05-world-and-entities.md)                 |
| Query                    | `ecs.query`                                | [Filtros y recorridos](08-queries.md)                        |
| TypeRegistry             | `ecs.types`                                | [Descriptors](04-descriptors-and-types.md)                   |
| SystemRegistry           | `ecs.systems`                              | [Sistemas](14-systems.md)                                    |
| FeatureRegistry          | `ecs.features`                             | [Features](15-features.md)                                   |
| EventBus / EventReceiver | `ecs.events` / `ecs.registerEventReceiver` | [Eventos](13-events.md)                                      |
| StateHandle              | `ecs.state` / descriptor de estado tipado  | [Estado](16-state.md)                                        |
| MultiValue               | `entity.multi`                             | [Componentes de registros múltiples](10-multi-components.md) |

El punto de importación principal es `forge-ecs`. Importar archivos internos de `src` vincula la aplicación a la ubicación de la implementación y no sustituye al entry point público del paquete.

## Dónde consultar la implementación exacta

- [world.ts](https://github.com/VitProg/forge-ecs/blob/main/src/world.ts): World, Entity, Query, batches y orquestación de snapshots.
- [query-filters.ts](https://github.com/VitProg/forge-ecs/blob/main/src/query-filters.ts): descriptores de condiciones y tipos de opciones de grafo.
- [descriptors.ts](https://github.com/VitProg/forge-ecs/blob/main/src/descriptors.ts): tokens de datos e interfaces de codec.
- [features.ts](https://github.com/VitProg/forge-ecs/blob/main/src/features.ts): factories de sistemas, etapas y fases de bootstrap.
- [events.ts](https://github.com/VitProg/forge-ecs/blob/main/src/events.ts): receivers y límites de lectura.
- [state.ts](https://github.com/VitProg/forge-ecs/blob/main/src/state.ts): máscaras dirty, batches detached y restauración.
- [numeric.ts](https://github.com/VitProg/forge-ecs/blob/main/src/numeric.ts): esquemas y columnas físicas.
- [multi.ts](https://github.com/VitProg/forge-ecs/blob/main/src/multi.ts): entradas repetibles y limpieza.

World también expone métodos internos de bajo nivel como `registerValue`/`registerSimple`, `has`/`ref`/`setTag`/`delete` por ID, `runQuery`/`runColumns`, `makeGid`/`assertEntity` y `structuralVersion`. Los usan las fachadas Entity/Query y no son una API segura alternativa para consumidores. Usa Entity y Query: un ID sin más no contiene información de ciclo de vida ni ownership. Que un helper esté exportado no lo convierte en un contrato recomendado para el juego.

También son helpers internos `MultiValue.addPrepared` y `World.checkBatch`/`testPredicate`/`selectQuery`/`applyQuery`. Se usan en la implementación y no sustituyen a las fachadas públicas `add`, `where`, los métodos terminales ni las operaciones batch.

Para auditar las firmas exactas, consulta los fuentes `src/*.ts` y las declaraciones generadas `dist/src/*.d.ts`. Las comprobaciones de tipos están en `test/*.types.ts`, y los contratos ejecutables, en `test/*.test.mjs`. Ejemplos del proyecto: [movement](https://github.com/VitProg/forge-ecs/blob/main/examples/movement.ts), [state-events](https://github.com/VitProg/forge-ecs/blob/main/examples/state-events.ts) y [destruction mock](https://github.com/VitProg/forge-ecs/blob/main/examples/destruction.ts).

---

[← Arquitectura y límites](22-limits.md) · [Índice](index.md) · [Benchmarks y elección de API →](24-benchmarks.md)
