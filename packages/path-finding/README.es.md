# @forge-ecs/path-finding

[English](README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Historial de cambios](CHANGELOG.es.md)

Búsqueda A* determinista en grafos dirigidos ponderados. El paquete no tiene dependencias de ejecución. Usa los nodos y las aristas de la ruta para construir geometría de movimiento en Path Following.

## Buscar una ruta

```ts
import { findPath } from '@forge-ecs/path-finding';

const graph = [[{ to: 1, cost: 2 }], []];
const route = findPath<number>(
    0,
    1,
    (node) => {
        return graph[node]!;
    },
    { maxExpansions: 100 },
);

if (route.status === 'found') {
    console.log(route.nodes, route.edges, route.cost);
}
```

`findPath(start, goal, neighbors, options?)` busca en el grafo que aporta la aplicación. La función `neighbors` devuelve un iterable de aristas salientes `Edge<Node>` con los campos `to` y `cost`. El resultado conserva las aristas originales y sus campos adicionales. Se admiten aristas paralelas. Las claves de los nodos se comparan como en un `Map` de JavaScript. Si la clave es un objeto, reutiliza la misma instancia.

## Coste, heurística y presupuesto

- Devuelve solo aristas transitables con costes finitos y no negativos. Mantén estables el grafo y el orden de las aristas durante cada búsqueda. Las prioridades iguales siguen el orden de inserción. Una ruta más barata puede reabrir un nodo.
- La función opcional `heuristic(node, goal)` debe devolver una cota inferior finita y no negativa del coste restante, y cero en la meta. El valor predeterminado es cero, lo que equivale al algoritmo de Dijkstra. Si cambia el mapa, inicia una búsqueda nueva con las aristas actuales.
- `maxExpansions` admite un entero seguro no negativo o `Infinity`, que es el valor predeterminado. Cada visita a las aristas salientes de un nodo cuenta como una expansión. La meta y las entradas obsoletas de la cola no consumen presupuesto.
- Un límite inválido o un coste o estimación inválidos encontrados durante la búsqueda provocan un `RangeError`. También se lanza si la meta es alcanzable pero incluso el coste acumulado mínimo desborda el rango numérico.

## Leer el resultado

- `found` incluye `nodes`, `edges`, `cost` y `expanded`. Si el origen coincide con la meta, la ruta tiene un nodo, ninguna arista, coste cero y cero expansiones. Este caso se acepta incluso con presupuesto cero.
- `budget-exhausted` incluye `expanded`. Aumenta el presupuesto y repite la búsqueda.
- `unreachable` incluye `expanded` e indica que no hay ruta en el grafo suministrado.

Ejecuta `corepack pnpm --filter @forge-ecs/path-finding example` desde la raíz del repositorio. El ejemplo del almacén encuentra el pasillo de menor coste, toma un desvío tras un cierre y devuelve `unreachable` cuando ambos pasillos están cerrados.
