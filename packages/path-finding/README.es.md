# @forge-ecs/path-finding

[English](README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Historial de cambios](CHANGELOG.es.md)

Encuentra una ruta de coste mínimo en un grafo dirigido y ponderado. Proporciona una función que devuelva las aristas salientes para carreteras, salas o cuadrículas generadas. El paquete no tiene dependencias de ejecución.

## Instalación

```sh
npm install @forge-ecs/path-finding
```

## Carreteras ponderadas

El ejemplo elige dos carreteras baratas frente a la carretera principal más cara. Añade un identificador a `closed` y repite la búsqueda. La distancia Manhattan es una cota inferior porque cada arista avanza un paso de la cuadrícula y cuesta al menos uno.

```ts
import { findPath } from '@forge-ecs/path-finding';

const points = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
];
const roads = [
    [
        { to: 1, cost: 5, road: 'main' },
        { to: 2, cost: 1, road: 'side' },
    ],
    [{ to: 3, cost: 1, road: 'east' }],
    [{ to: 3, cost: 1, road: 'south' }],
    [],
];
const closed = new Set<string>();
const route = findPath(
    0,
    3,
    (node) => {
        return roads[node]!.filter((e) => {
            return !closed.has(e.road);
        });
    },
    {
        heuristic: (node, goal) => {
            return (
                Math.abs(points[node]!.x - points[goal]!.x) +
                Math.abs(points[node]!.y - points[goal]!.y)
            );
        },
        maxExpansions: 100,
    },
);

if (route.status === 'found') {
    console.log(route.nodes, route.edges, route.cost); // [0, 2, 3], cost 2
} else if (route.status === 'budget-exhausted') {
    console.log('Retry with a larger budget', route.expanded);
} else {
    console.log('No route', route.expanded);
}
```

## API

`findPath<Node, Arc extends Edge<Node> = Edge<Node>>(start, goal, neighbors, options?)` devuelve `PathResult<Node, Arc>`. `neighbors(node)` devuelve un iterable de aristas salientes. `Edge<Node>` tiene los campos readonly `to: Node` y `cost: number`. Se conservan los campos adicionales. `SearchOptions<Node>` acepta `heuristic?: (node, goal) => number` y `maxExpansions?: number`. Los nodos se comparan como claves de `Map` de JavaScript. Reutiliza las mismas instancias de objetos.

## Reglas de búsqueda

- Los costes deben ser finitos y no negativos. Se admiten aristas de coste cero y paralelas. Excluye las carreteras cerradas de neighbors. Mantén estables el grafo y el orden de las aristas durante la búsqueda. Las prioridades iguales siguen el orden de descubrimiento. Una ruta más barata puede reabrir un nodo.
- Para obtener un resultado óptimo, la heurística debe ser finita, no negativa, cero en la meta y no superar el coste restante. Por defecto es cero, lo que da el algoritmo de Dijkstra. Una heurística admisible inconsistente puede causar expansiones repetidas.
- El presupuesto predeterminado es `Infinity`. Acepta un entero seguro no negativo o `Infinity`. Cada expansión visita las aristas salientes de un nodo. La meta y las entradas obsoletas no consumen presupuesto. Si origen y meta coinciden, se obtiene un resultado incluso con presupuesto cero.
- Los límites, costes o estimaciones inválidos encontrados provocan `RangeError`. También ocurre si el coste mínimo acumulado de una meta alcanzable supera el rango numérico. Las excepciones de las funciones proporcionadas se propagan.

## Resultados

- `found` incluye `nodes` con ambos extremos, las `edges` originales, `cost` y `expanded`. Si origen y meta coinciden, devuelve un nodo sin aristas y coste cero.
- `unreachable` incluye `expanded`. La cola se agotó sin alcanzar la meta.
- `budget-exhausted` incluye `expanded`. La búsqueda se detuvo antes de otra expansión. Aumenta el presupuesto o modifica el grafo. No se devuelve una ruta parcial.

## Moverse por la ruta

Path Finding devuelve nodos y aristas del grafo. Conviértelos en geometría continua para [Path Following](https://forge-ecs.vikbite.eu/es/path-following), que ejecuta el movimiento. Repite la búsqueda cuando cambie el mapa.
