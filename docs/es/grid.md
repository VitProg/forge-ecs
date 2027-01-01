# Grid

Usa una cuadrícula para validar objetos de varias celdas y registrar la ocupación exclusiva. La aplicación define el terreno transitable.

<!--@include: ../../packages/grid/README.es.md{5,}-->

## Ejemplos

El ejemplo de colocación gira un edificio y rechaza conflictos. El ejemplo táctico mueve una unidad conservando las celdas de otras unidades.

<<< ../../packages/grid/examples/placement.ts

<<< ../../packages/grid/examples/tactics.ts

Usa [Path Finding](path-finding.md) para calcular rutas con tus propias reglas de terreno y ocupación.
