# Arquitectura y límites

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Guía completa](index.md) · API **0.4.0**

La biblioteca usa descriptors de runtime únicos e instancias ordinarias de World. Los tipos de datos se infieren de los descriptors.

Los componentes Object se guardan como objetos JavaScript indexados; los componentes numéricos, como columnas TypedArray con vistas de objeto checked. Se reutilizan las máscaras de presencia y los prepared bindings de Query. Los recorridos normales permiten cambios estructurales con live recheck; los recorridos stable los prohíben mientras dure el callback. Los iteradores usan un snapshot diferido y vuelven a comprobar los candidatos antes de cada yield, pero no mantienen un guard entre llamadas a `next`.

Los snapshots JSON requieren `stableId` explícito y un codec para valores complejos; los datos se restauran en esquemas registrados de antemano. La serialización no clona de forma genérica objetos arbitrarios ni incluye automáticamente servicios de usuario.

No se implementan clusters/streaming, workers/jobs paralelos, seguimiento Added/Changed/Mut de componentes, Enable/Disable, consultas de grafos ponderadas o por patrón, clonación profunda de subgrafos, snapshots parciales, migraciones automáticas de esquemas, inspector de editor ni integración con un renderer o sistema de física concreto. Los contratos y límites detallados están en la [referencia de arquitectura](ARCHITECTURE.md).

## Límites de las garantías

| Límite               | Garantía                                                                  | Responsabilidad que sigue correspondiendo a la aplicación                                 |
| -------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Tipos de datos       | El descriptor se relaciona con `set`/`ref`/query/event/state              | No eludir los tipos con `any` o conversions arbitrarias                                   |
| Ciclo de vida Entity | Los handles stale no se convierten en la nueva entity al reciclar un slot | Usar gid para referencias duraderas y comprobar con `resolve`                             |
| Callback stable      | Las llamadas estructurales se prohíben durante el callback síncrono       | No conservar refs/columns prestados para usarlos tras un `await`                          |
| Recorrido normal     | Starting candidates y live recheck                                        | No considerar vigente un ref viejo tras `set`/`delete`/`destroy`                          |
| Eventos              | Cursores independientes y límites de batch                                | No modificar el payload compartido de forma que otros receivers reciban datos inesperados |
| Guardado             | Validación de esquemas y restauración por `stableId`                      | Versionar datos, validar formato externo, gestionar slots y migraciones de archivos       |

## Alternativas a mecanismos no disponibles

Para procesamiento paralelo, se pueden diseñar mundos independientes e intercambiar datos desde el host; ForgeECS no proporciona un World mutable compartido y seguro entre hilos. Para streaming y niveles de detalle distintos, empieza por batches, eventos y recursos explícitos de la aplicación. Para handles de renderer/física, define tus hooks de ownership y respeta los safe points.

No simules una capacidad ausente llamando a métodos internos de bajo nivel de World por ID numérico: eso elude el contrato de ciclo de vida cómodo de Entity y no añade automáticamente la semántica que necesitas.

---

[← Recetas](21-recipes.md) · [Índice](index.md) · [Referencia de exports →](23-api-reference.md)
