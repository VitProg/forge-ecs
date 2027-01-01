# @forge-ecs/path-finding

[English](README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Changelog](CHANGELOG.md)

Deterministic A* search on weighted directed graphs. The package has no runtime dependencies. Use the resulting nodes and edges to build movement geometry for Path Following.

## Find a route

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

`findPath(start, goal, neighbors, options?)` searches the graph supplied by the caller. The `neighbors` function returns an iterable of outgoing `Edge<Node>` objects. Each edge has `to` and `cost`. Extra fields on a custom edge type are preserved because the result holds the original edges. Parallel edges are supported. Node keys follow JavaScript `Map` equality. Reuse the same object when an object is a node key.

## Cost, heuristic and budget

- Return only traversable edges. Costs must be finite and nonnegative. Keep the graph and edge order stable during a search. Equal priorities follow insertion order, and a cheaper route can reopen a node.
- The optional `heuristic(node, goal)` must be a finite nonnegative lower bound on remaining cost and must return zero at the goal. The default is zero, which gives Dijkstra's algorithm. For a changing map, start a new search with the current edges.
- `maxExpansions` is a nonnegative safe integer or `Infinity` and defaults to `Infinity`. Each visit to a node's outgoing edges counts as one expansion. The goal and stale queue entries cost no expansions.
- Invalid options, encountered edge costs or estimates throw `RangeError`. A reachable goal whose cheapest accumulated cost overflows also throws `RangeError`.

## Read the result

- `found` includes `nodes`, `edges`, `cost` and `expanded`. If the start is the goal, there is one node, no edges, zero cost and zero expansions. A zero budget still accepts this case.
- `budget-exhausted` includes `expanded`. Retry with a larger budget.
- `unreachable` includes `expanded` and means no route exists on the supplied graph.

Run `corepack pnpm --filter @forge-ecs/path-finding example` from the repository root. The warehouse example finds the cheapest aisle, takes a detour after a closure, and reports `unreachable` when both aisles close.
