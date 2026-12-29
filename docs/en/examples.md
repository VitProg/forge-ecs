# Runnable examples

These 17 standalone TypeScript programs are executable guides to common ForgeECS workflows. Each program registers its own types, creates and disposes its own world where needed, and uses runtime assertions to make the expected result or safety contract observable. The examples demonstrate library behavior without adding renderer, physics, or host-engine dependencies.

Run the complete set from the repository root with `pnpm examples`. To run one program, first build and then invoke its compiled JavaScript, for example `pnpm build` followed by `node dist/examples/queries.js`. Source files are linked below for direct inspection.

## Programs

### `basics.ts` — worlds, entities, and identity

Introduces `createWorld`, `component`, entity creation, `EntityGID`, `resolve`, destruction, and slot reuse. Assertions confirm that a saved GID resolves to its live entity, a replacement can reuse a slot with a new identity, and a stale reference is no longer treated as alive. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/basics.ts).

### `components-tags.ts` — object and numeric components, tags

Shows ordinary object components, a numeric component, `tag`, `setTag`, `hasAll`, `read`, and `ref`. It verifies that data can be mutated through a reference, a tag records presence without payload, and optional component lookup behaves as expected. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/components-tags.ts).

### `queries.ts` — filters and query traversal

Combines `all`, `any`, `none`, `not`, `or`, and `where` with terminal operations and callback/iterator traversal. Assertions check which entities match and demonstrate that structural changes inside a stable traversal are rejected while permitted reads and field updates preserve the query contract. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/queries.ts).

### `numeric-columns.ts` — numeric storage and direct columns

Uses `numericComponent`, `F32`, and `I32`, then reads numeric values through `ref` and a query's `forEachColumns` callback. It checks column values and entity IDs and confirms that an out-of-range numeric write is rejected rather than silently corrupting the stored data. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/numeric-columns.ts).

### `batch-copy.ts` — batch operations, copying, and cloning

Demonstrates `setMany`, `addMany`, `copyFrom`, `clone`, and query-level batch operations for ordinary components and a tag. Assertions compare copied and cloned data and confirm the resulting entities match the intended component filters. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/batch-copy.ts).

### `multi.ts` — repeated component records

Registers a `multiComponent`, adds several records, and exercises ordered and unordered removal. The checks verify active length and retained values, and confirm that invalid indices are rejected without changing the collection unexpectedly. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/multi.ts).

### `movement.ts` — a small update system

Creates position and velocity components, excludes entities carrying a `Dead` tag with `none`, and updates matching entities from an `addUpdate` system. The example runs the host-driven update and asserts the resulting position while an excluded entity remains unchanged. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/movement.ts).

### `relations-graphs.ts` — graph queries and traversal

Builds a graph with a many-valued `relation`, then uses reverse lookup, target filters, reachability, and breadth-first search. Assertions verify reachable nodes and a shortest path, and show that deleting a target applies the configured relation cleanup policy. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/relations-graphs.ts).

### `resources.ts` — owned and borrowed resources

Registers resources with lifecycle callbacks and demonstrates owned values, borrowed aliases, replacement, deletion, and world reset. Counters assert that ForgeECS invokes cleanup for values it owns while a borrowed host service remains under host ownership. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/resources.ts).

### `events.ts` — independent event receivers

Sends typed events to multiple receivers registered at different times. The expected totals confirm that receivers keep independent cursors and that a late receiver observes events sent after its registration. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/events.ts).

### `systems.ts` — lifecycle, stages, and scheduling

Uses system factories and the system manager to demonstrate initialization, host-driven stages, ordering, and rate-limited work. Assertions record the order of callbacks and the number of updates, making lifecycle and scheduling behavior visible without a host engine. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/systems.ts).

### `features.ts` — feature bootstrap

Defines a `FeatureBase` implementation that registers a component and a one-shot system during bootstrap. The example verifies that the shared registration passes complete and the system creates its expected entity exactly once. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/features.ts).

### `state-events.ts` — typed state and change notifications

Combines `StateBase`, typed state access, dirty masks, `changedEvent`, and event receivers. Assertions confirm that a domain setter changes the value, marks the intended state, and produces a notification that a receiver can read. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/state-events.ts).

### `detailed-state.ts` — detailed collection changes

Implements detailed change capture with `StateBase` and `DetailedChangeBatch`, then dispatches a typed event for a detached batch of collection changes. Checks verify the captured entries and that a subsequent capture does not repeat changes already consumed. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/detailed-state.ts).

### `destruction.ts` — cleanup across entity teardown and reload

Combines lifecycle hooks, a `multiComponent`, relations, and snapshot reload. Counters and assertions verify that deleting entities and replacing world contents invoke the expected cleanup hooks and leave the reloaded entities and relationships in a consistent state. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/destruction.ts).

### `snapshots.ts` — stable schemas and GID codecs

Defines a component with `stableId` and a custom codec that serializes an entity reference through `encodeGid` and `decodeGid`. The program checks round-trip identity and rejects malformed snapshot data before it can create invalid references. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/snapshots.ts).

### `contracts.ts` — expected safety errors

Exercises invalid component access, query nesting, and structural mutation guards. Each negative case is wrapped in an explicit assertion so the program succeeds only when the expected operation is rejected with the library's documented safety behavior. [View the source](https://github.com/VitProg/forge-ecs/blob/main/examples/contracts.ts).
