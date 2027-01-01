# Planificación de acciones con GOAP

Observa cómo cambia el objetivo del [asentamiento](showcase/settlement.md) al perder una ruta. [Utility AI](utility-ai.md) elige el objetivo, GOAP planifica las acciones y la [búsqueda de rutas](path-finding.md) conecta los lugares.

En el asentamiento, [Jobs](jobs.md) registra las asignaciones, [Inventory](inventory.md) guarda y transfiere recursos y [Grid](grid.md) registra las celdas ocupadas. La aplicación define los objetivos, el terreno y las reglas de construcción.

<!--@include: ../../packages/goap/README.es.md{2,}-->

## Cómo recupera el asentamiento una entrega

Un único planificador gestiona los objetivos de desarrollo. Los trabajadores construyen el almacén y el horno, y después las viviendas tienen prioridad sobre el puente y la armería. Cada obra tiene su propio presupuesto de materiales. Los trabajadores llevan una unidad por viaje y empiezan a construir tras completar la entrega. El almacén requiere 7 de madera, el puente 4 de madera y el cuartel 13 de madera y 7 de piedra.

El puente abre el acceso a la isla oriental. Si un árbol bloquea el paso mientras un trabajador lleva piedra, conserva la carga. Utility AI da prioridad a despejar el camino. El planificador recibe el objetivo `{ roadOpen: true }` y puede elegir `clear-road`. Al reabrirse el paso, se programa la devolución de la carga. La piedra queda disponible para construir cuando llega al almacén.

La armería fabrica equipo para entrenar a cinco patrulleros. Los residentes entran en sus casas cuando están libres y salen al recibir un trabajo. Mientras tiene combustible, el horno quema un tronco cada 12 segundos de simulación. Los trabajadores siguen abasteciéndolo después del entrenamiento.

El puerto se construye después del cuartel y ocupa celdas de tierra y agua. La construcción del barco espera a que se entrenen los cinco patrulleros. El barco terminado sale del mapa visible durante 105 segundos de simulación y vuelve al muelle. Selecciona el puerto o el barco para consultar su estado y los viajes completados.
