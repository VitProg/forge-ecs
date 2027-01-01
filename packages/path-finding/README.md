# @forge-ecs/path-finding

[English](README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Changelog](CHANGELOG.md)

Find a least-cost route through a directed, weighted graph. Supply the graph as a function returning outgoing edges, so the same search works with roads, rooms or generated grids. The package has no runtime dependencies.

## Install

```sh
npm install @forge-ecs/path-finding
```

## Weighted roads

The example prefers two cheap roads over the expensive main road. Add a road ID to `closed` and search again to account for a closure. Manhattan distance is a lower bound here because every edge moves one grid step and costs at least one.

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

`findPath<Node, Arc extends Edge<Node> = Edge<Node>>(start, goal, neighbors, options?)` returns `PathResult<Node, Arc>`. `neighbors(node)` returns an iterable of outgoing arcs. `Edge<Node>` has readonly `to: Node` and `cost: number`; extra arc fields are preserved in the result. `SearchOptions<Node>` accepts `heuristic?: (node, goal) => number` and `maxExpansions?: number`. Node identity follows JavaScript `Map` equality. Reuse object instances as keys.

## Search rules

- Costs must be finite and nonnegative. Zero-cost and parallel edges are supported. Omit closed edges from the neighbor iterable. Keep the graph and edge order stable during a search. Equal priorities follow discovery order; a cheaper route can reopen a node.
- The heuristic must be finite, nonnegative, zero at the goal and never overestimate the remaining cost for optimal results. It defaults to zero, giving Dijkstra's algorithm. An inconsistent admissible heuristic can cause repeat expansions.
- The budget defaults to `Infinity` and accepts a nonnegative safe integer or `Infinity`. Each expansion visits a node's outgoing edges. The goal and stale queue entries do not consume budget. Start equal to goal succeeds even with a zero budget.
- Invalid limits, encountered costs or estimates throw `RangeError`. A reachable goal whose minimum accumulated cost exceeds the numeric range also throws `RangeError`. Exceptions from callbacks propagate.

## Results

- `found` contains `nodes` (including both endpoints), `edges` (the original arcs), `cost` and `expanded`. A start equal to the goal yields one node, no edges and cost zero.
- `unreachable` contains `expanded` and means the queue was exhausted without reaching the goal.
- `budget-exhausted` contains `expanded`. The search stopped before another expansion. Retry with a larger budget or revise the graph. The result contains no partial path.

## Move along the route

Path Finding returns graph nodes and edges. Map them to continuous geometry for [Path Following](https://forge-ecs.vikbite.eu/path-following), which executes movement. Search again when the map changes.
