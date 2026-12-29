# Relations and Graphs

[Full guide](index.md) · API **0.5.0**

Relations represent directed links between entities, such as a unit targeting another unit or an object attached to a parent. Use them when code needs to query links from either side or traverse a graph, with an explicit policy for what happens when a target is removed.

```ts
const parent = relation(); // Single relation. Linking another target replaces this one.
const targets = relation({ many: true, onTargetDelete: 'remove' });
const attachedTo = relation({ onTargetDelete: 'destroy-source' });
```

Register a relation through `ecs.types.relation(...)` before use. `entity.link(def, target)` accepts an `Entity` or `EntityGID` **from the current world**, validates that the target is live, and returns the source entity.

`entity.targets(def)` returns a new readonly array of GIDs. `entity.unlink(def, target)` removes a specific link, or all links when the target is omitted, and returns a boolean. `ecs.sources(def, target)` returns sources from the reverse index.

When a target is destroyed, the `remove` policy removes incoming links. `destroy-source` removes dependent source entities. Relation presence is cleared when no targets remain. Decide the game semantics of cascade deletion in advance. Any real edge change invalidates the query cache, even when relation presence is unchanged. Linking the same target again has no effect.

## Graph query operators and BFS

```ts
// doc-check: graph-queries
import {
    all,
    createWorld,
    reachableFrom,
    relatedTo,
    relation,
    tag,
    withTarget,
} from '@forge-ecs/core';

const children = relation({ many: true });
const Active = tag();
const ecs = createWorld();

ecs.types.relation(children)
    .tag(Active);
ecs.initialize();

const [root, left, right, leaf] = ecs.newEntities(4);

if (!root || !left || !right || !leaf) {
    throw Error('Missing entities');
}

root.link(children, left)
    .link(children, right);
left.link(children, leaf);
right.link(children, leaf);
leaf.setTag(Active);

if (
    ecs.query(relatedTo(children, leaf))
        .count() !== 2
) {
    throw Error('Direct sources');
}

if (
    ecs.query(withTarget(children, all(Active)))
        .count() !== 2
) {
    throw Error('Target filter');
}

if (
    ecs.query(reachableFrom(children, root))
        .count() !== 3
) {
    throw Error('Transitive deduplication');
}

const path = ecs.findPath(children, root, leaf);

if (path.length !== 3 || path[0] !== root || path[2] !== leaf) {
    throw Error('Shortest path');
}

leaf.link(children, root);

// Cycles are allowed and do not cause infinite recursion.
if (ecs.traverse(children, root).length !== 3 || !ecs.hasPath(children, root, root)) {
    throw Error('Cycle handling');
}

ecs.dispose();
```

| Query filter                           | Entities selected                                               |
| -------------------------------------- | --------------------------------------------------------------- |
| `relatedTo(Rel, target)`               | Entities with a direct outgoing edge to `target`.               |
| `relatedFrom(Rel, source)`             | Entities with a direct incoming edge from `source`.             |
| `reachableTo(Rel, target, options?)`   | Entities with a path to `target`.                               |
| `reachableFrom(Rel, source, options?)` | Entities reachable from `source`.                               |
| `withTarget(Rel, ...filters)`          | Entities with at least one direct target matching every filter. |
| `withSource(Rel, ...filters)`          | Entities with at least one direct source matching every filter. |

Graph filters can be nested in `and`/`or`/`not` and inside neighbor `withTarget`/`withSource` filters. They filter entities but do not provide callback data arguments. Add a root `all` filter for those. Reachability options include `maxDepth`, a nonnegative integer edge count, and `includeStart`, which allows a path of length zero. Depth is unlimited by default. Do not pass Infinity in place of an omitted `maxDepth`.

Without `includeStart`, an entity can still match Reachable if a nonempty cycle or self-edge exists. `relatedTo`/`relatedFrom` include a direct self-link. A fixed endpoint is captured as a GID. After its destroy/reset/load, the filter does not begin referring to a new entity with the same ID. Recreate it with the new GID. Endpoint-free `withTarget`/`withSource` filters can be reused after load.

| World graph API                          | Result                                                                     |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| `traverse(Rel, start, options?)`         | BFS snapshot of unique entities, outgoing by default, excluding the start. |
| `descendants(Rel, start, options?)`      | `traverse` over outgoing edges.                                            |
| `ancestors(Rel, start, options?)`        | `traverse` over incoming edges.                                            |
| `findPath(Rel, start, target, options?)` | Shortest BFS path including both endpoints, or `[]` if none exists.        |
| `hasPath(Rel, start, target, options?)`  | Whether such a path exists.                                                |

`traverse`/`findPath` accept `direction="outgoing"`/`"incoming"`, `maxDepth`, and `includeStart`. Direction follows the link direction, not the descriptor name. For `children`, links usually point from parent to child. For `parent`, they often point from child to parent, so `ancestors`/`descendants` depend on the edge model.

By default, `traverse` does not return the start again through a cycle. `includeStart` adds it exactly once. By default, `findPath(start, start)` searches for a nonempty cycle. `includeStart=true` allows `[start]`. When multiple shortest paths exist, edge order breaks ties. BFS is iterative and uses a visited set, so graph depth does not consume recursive call stack. Traversal APIs reject stale/foreign endpoints. A graph filter with a stale GID from its own world returns no matches.

This traverses a single relation descriptor. It is not a full graph query language. Arbitrary patterns/weighted paths, joins with data predicates on targets, and automatic subgraph cloning are not implemented. For a large graph, account for O(V+E), visited-set memory, and rebuilds after edge changes.

## Cardinality and cleanup

| Descriptor setting                 | Contract                                                            |
| ---------------------------------- | ------------------------------------------------------------------- |
| `relation()`                       | Single relation. Linking a new target replaces the previous target. |
| `relation({ many: true })`         | Multi relation. Stores several unique targets per source.           |
| `onTargetDelete: 'remove'`         | Removes an incoming edge when its target is destroyed.              |
| `onTargetDelete: 'destroy-source'` | Destroys a source when its target is destroyed.                     |

`link` validates that the source is live and the target belongs to the same world. Passing a stale or foreign target throws. `targets` returns a new readonly array of immutable GIDs, so caller mutations do not affect the relation. `sources` returns an array of current wrappers. Linking an existing edge again is a no-op. Removing the last edge clears relation presence, which affects `all(rel)`.

| World method   | Signature                                                       | Result                                                  |
| -------------- | --------------------------------------------------------------- | ------------------------------------------------------- |
| `ecs.sources`  | `ecs.sources(def, target): readonly Entity[]`                   | Live sources of direct incoming edges.                  |
| `ecs.traverse` | `ecs.traverse(def, start, options?): readonly Entity[]`         | BFS of unique entities, excluding the start by default. |
| `ecs.findPath` | `ecs.findPath(def, start, target, options?): readonly Entity[]` | Shortest path including endpoints, or an empty array.   |
| `ecs.hasPath`  | `ecs.hasPath(def, start, target, options?): boolean`            | Reachability check with the same options.               |

Graph operations work on one descriptor. `direction` controls edge traversal. Target-deletion policy is part of the domain model. `destroy-source` may cascade and run lifecycle cleanup for source components.

[← Multi components](10-multi-components.md) · [Contents](index.md) · [Resources and services →](12-resources.md)
