# Guía de ForgeECS

[Historial de cambios](changelog/core.md)

ForgeECS es una biblioteca de TypeScript para la lógica de juegos y las simulaciones. Representa personajes, proyectiles y objetos como entidades con componentes de posición, velocidad y salud. Los sistemas aplican reglas a las entidades que contienen los datos necesarios.

Usa ForgeECS para organizar los datos y el comportamiento de tu aplicación mientras el host controla el renderizado y el bucle principal. Por ejemplo, ForgeECS puede actualizar posiciones mientras PixiJS dibuja los sprites correspondientes. ForgeECS no incluye un adaptador PixiJS listo para usar. Esta guía describe la API **0.5.0**.

## Por dónde empezar

Para una primera lectura, consulta [conceptos básicos](01-concepts.md), [instalación](02-installation.md) y [un ejemplo funcional](03-quick-start.md). El [catálogo de ejemplos ejecutables](examples.md) describe los 17 programas independientes, las API que muestran, sus comprobaciones y su código fuente. Para organizar una feature de juego, continúa con [componentes](06-components.md), [consultas](08-queries.md), [sistemas](14-systems.md) y [features](15-features.md).

Si necesitas acceder a la entidad y a sus datos, empieza por `forEachEntityComponents` y `forEachStableEntityComponents` en el capítulo de consultas. Para usar `for...of`, puedes recorrer la consulta directamente o usar `iterate` y `iterateComponents`.

## Paquetes opcionales

[ForgeECS DevTools](devtools.md) añade un panel de Chrome de solo lectura para mundos, entidades, consultas, recursos, estado, eventos y sistemas. La guía ilustrada explica la instalación gratuita desde GitHub, la integración solo en desarrollo y las actualizaciones manuales. [Descargar la extensión y el adaptador](https://github.com/VitProg/forge-ecs-devtools/releases).

## Referencias adicionales

| Documento                                 | Descripción                                                  |
| ----------------------------------------- | ------------------------------------------------------------ |
| [Consultas rápidas](FAST-QUERIES.md)      | Callbacks, iteradores, columnas y ciclo de vida de los datos |
| [Arquitectura y límites](ARCHITECTURE.md) | Modelo de datos, contratos y límites actuales                |
| [Plugin de ESLint](eslint.md)             | Comprobaciones estáticas de nombres y seguridad de consultas |

## Capítulos

| Capítulo                                                          | Contenido                                                                          |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [1. Conceptos básicos](01-concepts.md)                            | Entidades, componentes, consultas y sistemas                                       |
| [2. Instalación e inicio](02-installation.md)                     | Instalación, compilación y configuración de TypeScript                             |
| [3. Primer ejemplo funcional](03-quick-start.md)                  | Registro, movimiento de entidades y liberación del mundo                           |
| [4. Descriptores y tipos](04-descriptors-and-types.md)            | Identidad de descriptors, inferencia y límites de TypeScript                       |
| [5. Mundo y ciclo de vida de entidades](05-world-and-entities.md) | Mundos, EntityGID, generaciones y reutilización de IDs                             |
| [6. Componentes ordinarios](06-components.md)                     | Acceso, hooks de ciclo de vida, batches, clone y copy                              |
| [7. Componentes numéricos](07-numeric-components.md)              | F32/F64/I32/U32, vistas record y columnas directas                                 |
| [8. Consultas y modos de iteración](08-queries.md)                | Filtros, callbacks, `for...of` y reglas de mutación                                |
| [9. Etiquetas](09-tags.md)                                        | Presencia de etiquetas sin datos adicionales                                       |
| [10. Componentes de registros múltiples](10-multi-components.md)  | Varias entradas por entidad, longitud activa y liberación                          |
| [11. Relaciones](11-relations-and-graphs.md)                      | Relaciones, filtros de grafos, BFS, rutas y limpieza de destinos                   |
| [12. Recursos y dependencias](12-resources.md)                    | Servicios compartidos, ownership y aliases prestados                               |
| [13. Eventos](13-events.md)                                       | Receptores independientes, lectura por lotes y errores                             |
| [14. Sistemas y orden de ejecución](14-systems.md)                | Etapas invocadas por el host, factories tipadas, orden y ciclo de vida del sistema |
| [15. Módulos de lógica e inicio del mundo](15-features.md)        | Agrupar módulos de lógica mediante fases de bootstrap                              |
| [16. Estado](16-state.md)                                         | Estado tipado, setters, seguimiento de cambios y changedEvent                      |
| [17. Cambios detallados de estado](17-detailed-state.md)          | Ediciones precisas de colecciones y batches detached                               |
| [18. Guardar y cargar](18-snapshots.md)                           | stableId, codecs, identidad y secuencia de carga                                   |
| [19. Errores, ownership y liberación](19-errors-and-ownership.md) | Ownership de recursos, puntos seguros y recuperación de errores                    |
| [20. Almacenamiento y rendimiento](20-storage-and-performance.md) | Almacenamiento, prepared bindings y elección del recorrido                         |
| [21. Recetas](21-recipes.md)                                      | Detect → event → Apply, host loop e integración                                    |
| [22. Arquitectura y límites](22-limits.md)                        | Límites actuales y funcionalidades no incluidas                                    |
| [23. Referencia de exports](23-api-reference.md)                  | Exports del paquete y ubicación del código fuente                                  |
| [24. Benchmarks y elección de API](24-benchmarks.md)              | Node.js, Chromium, comparación con C#, metodología y recomendaciones               |

## Autoría e inspiración

ForgeECS se implementó de forma independiente en TypeScript. La arquitectura y la organización de la documentación recibieron inspiración de [StaticECS para C#](https://github.com/Felid-Force-Studios/StaticEcs). ForgeECS es un proyecto separado, no es un port de StaticECS ni contiene su código.
