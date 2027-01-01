# Planificación de acciones con GOAP

Observa cómo cambia el objetivo del [asentamiento](showcase/settlement.md) al perder una ruta. [Utility AI](utility-ai.md) elige el objetivo, GOAP planifica las acciones y la [búsqueda de rutas](path-finding.md) conecta los lugares.

En el asentamiento, [Jobs](jobs.md) registra las asignaciones, [Inventory](inventory.md) guarda y transfiere recursos y [Grid](grid.md) registra las celdas ocupadas. La aplicación define los objetivos, el terreno y las reglas de construcción.

<!--@include: ../../packages/goap/README.es.md{2,}-->

## Cómo recupera el asentamiento una entrega

Un único planificador dirige el asentamiento. Los trabajadores llevan 10 unidades de madera desde el bosque hasta la primera obra y construyen allí el almacén. Cada edificio siguiente tiene sus propios materiales. El cuartel, por ejemplo, requiere 20 de madera y 10 de piedra. Un trabajador lleva una unidad por viaje y la obra puede empezar cuando se completa la entrega. El encargado puede mandar a un trabajador a por madera mientras otro recoge piedra.

Los trabajadores marcan la obra del puente en la orilla más cercana y entregan seis unidades de madera. La otra isla queda accesible cuando termina la construcción. Más tarde, un árbol cae mientras un trabajador lleva piedra. La búsqueda de rutas detecta que el paso está cerrado y el trabajador conserva la carga. Utility AI da prioridad a despejar el camino. El controlador recibe `{ roadOpen: true }` y selecciona `clear-road`.

Al abrirse el paso, se programa la devolución de la carga. La piedra solo queda disponible para construir cuando llega al almacén. Si el trabajador lleva piedra y el panel indica cero, revisa su tarea y las reservas para distinguir un retraso del transporte de un error en las condiciones previas.

La armería fabrica un equipo por encargo. El equipo llega al almacén, se lleva al cuartel y se usa para formar a un patrullero. El encargado repite el ciclo hasta que los cinco patrulleros salen al mapa. Después, los trabajadores siguen atendiendo encargos de suministro. Mientras tiene combustible, el horno quema un tronco cada 12 segundos de simulación. Los trabajadores llevan el combustible desde el almacén y los árboles talados vuelven a crecer al cabo de un tiempo.
