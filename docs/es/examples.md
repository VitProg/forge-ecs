# Ejemplos

[Historial de cambios](changelog/examples.md)

Explora 17 programas pequeños y autocontenidos sobre conceptos individuales de ForgeECS. Para demostraciones de mayor escala, visita [Proyectos destacados](showcase.md).

Para paquetes opcionales, consulta [Utility AI](utility-ai.md) y el [índice espacial](spatial.md) para buscar entidades puntuales cercanas.

## Ejemplos pequeños y ejecutables

## Contenido

### Fundamentos y datos

- [Mundos, entidades e identidad](examples/basics.md)
- [Componentes objeto y numéricos, tags](examples/components-tags.md)

### Consultas y relaciones

- [Filtros y recorridos de consultas](examples/queries.md)
- [Almacenamiento numérico y columnas directas](examples/numeric-columns.md)
- [Operaciones por lotes, copia y clonación](examples/batch-copy.md)
- [Registros repetidos de componentes](examples/multi.md)
- [Consultas y recorridos de grafos](examples/relations-graphs.md)

### Lógica de aplicación

- [Un sistema de actualización pequeño](examples/movement.md)
- [Recursos propios y prestados](examples/resources.md)
- [Receptores de eventos independientes](examples/events.md)
- [Ciclo de vida, etapas y programación](examples/systems.md)
- [Bootstrap de features](examples/features.md)

### Estado, persistencia y seguridad

- [Estado tipado y notificaciones de cambios](examples/state-events.md)
- [Cambios detallados de colecciones](examples/detailed-state.md)
- [Limpieza al destruir entidades y recargar](examples/destruction.md)
- [Esquemas estables y codecs GID](examples/snapshots.md)
- [Errores de seguridad esperados](examples/contracts.md)

Cada página explica el objetivo y la secuencia, indica el resultado verificado por comprobaciones y ofrece una sección plegada con el código completo.

Ejecuta los 17 programas con `pnpm dlx @forge-ecs/examples`. Usa `--list` para ver los slugs disponibles o indica uno, por ejemplo `queries`.
