# Ejemplos

Explora demostraciones amplias para navegador y pequeños programas autocontenidos sobre conceptos individuales de ForgeECS.

## Proyectos grandes

### Lots of Cubes

![Lots of Cubes ejecutándose con WebGPU, 1.000 cubos y métricas de CPU](/showcase/lots-of-cubes.jpg)

Una simulación numérica integrada con ForgeECS envía transformaciones compactas a un renderizador por lotes de PixiJS 3D. La demo incluye controles de 1.000 a 10.000 cubos, pausa y reinicio, órbita de cámara y métricas de CPU. No se mide el tiempo de ejecución de la GPU.

[Abrir demo en vivo](https://forge-ecs.vikbite.eu/demos/cubes/) · [Espejo en GitHub Pages](https://vitprog.github.io/forge-ecs-cubes/) · [Repositorio del código](https://github.com/VitProg/forge-ecs-cubes) · [Detalles del proyecto](showcase.md)

### N-body

![Simulación de una galaxia N-body en el navegador con métricas de CPU en directo](/showcase/nbody.jpg)

Una galaxia 2D pequeña usa columnas numéricas de ForgeECS y fuerzas por pares suavizadas, calculadas en la CPU. Incluye reinicio con semilla, pausa y escala temporal, desplazamiento y zoom, y métricas de tiempo de CPU.

[Abrir demo N-body](https://forge-ecs.vikbite.eu/demos/nbody/) · [Espejo en GitHub Pages](https://vitprog.github.io/forge-ecs-nbody/) · [Código fuente](https://github.com/VitProg/forge-ecs-nbody) · [Detalles del proyecto](showcase.md)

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
